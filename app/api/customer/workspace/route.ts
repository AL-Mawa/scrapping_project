import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";

import { getAuthenticatedUser, apiErrorResponse, ApiError } from "@/lib/server/auth";
import {
  ensureWorkspaceIndexes,
  getMongoDb,
  type MongoStringIdDocument,
} from "@/lib/server/mongodb";

export const runtime = "nodejs";

const validStatuses = ["New", "Reviewing", "In use", "Follow-up", "Archived"] as const;

function isWorkspaceStatus(value: unknown): value is (typeof validStatuses)[number] {
  return (
    typeof value === "string" && validStatuses.includes(value as (typeof validStatuses)[number])
  );
}

export async function GET(request: Request) {
  try {
    const { user } = await getAuthenticatedUser(request);
    const db = await getMongoDb();
    await ensureWorkspaceIndexes(db);

    const [wallet, purchases, transactions, notifications, topups] = await Promise.all([
      db.collection<MongoStringIdDocument>("wallets").findOne({ _id: user.id }),
      db
        .collection<MongoStringIdDocument>("purchases")
        .find({ userId: user.id })
        .sort({ createdAt: -1 })
        .limit(200)
        .toArray(),
      db
        .collection<MongoStringIdDocument>("wallet_transactions")
        .find({ userId: user.id })
        .sort({ createdAt: -1 })
        .limit(100)
        .toArray(),
      db
        .collection<MongoStringIdDocument>("notifications")
        .find({ userId: user.id })
        .sort({ createdAt: -1 })
        .limit(100)
        .toArray(),
      db
        .collection<MongoStringIdDocument>("topups")
        .find({ userId: user.id, status: { $in: ["pending_payment", "pending_admin_approval"] } })
        .sort({ createdAt: -1 })
        .limit(20)
        .toArray(),
    ]);

    return NextResponse.json({
      walletBalancePaise: wallet?.["balancePaise"] ?? 0,
      purchases: purchases.map(({ _id, userId: _userId, ...purchase }) => ({
        ...purchase,
        id: String(_id),
      })),
      transactions: transactions.map(({ _id, userId: _userId, ...transaction }) => ({
        ...transaction,
        id: String(_id),
      })),
      notifications: notifications.map(({ _id, userId: _userId, ...notification }) => ({
        ...notification,
        id: String(_id),
      })),
      pendingTopups: topups.map(({ _id, userId: _userId, amountPaise, status, createdAt }) => ({
        id: String(_id),
        amountPaise,
        status,
        createdAt,
      })),
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const { user } = await getAuthenticatedUser(request);
    const body = (await request.json()) as Record<string, unknown>;
    const db = await getMongoDb();
    await ensureWorkspaceIndexes(db);

    const purchases = db.collection<MongoStringIdDocument>("purchases");
    const notifications = db.collection<MongoStringIdDocument>("notifications");

    if (body["action"] === "updatePurchase") {
      const purchaseId = body["purchaseId"];
      const patch: Record<string, unknown> = {};
      if (typeof purchaseId !== "string" || !purchaseId) {
        throw new ApiError("A purchase ID is required.", 400);
      }
      if (body["status"] !== undefined) {
        if (!isWorkspaceStatus(body["status"]))
          throw new ApiError("Invalid workspace status.", 400);
        patch["status"] = body["status"];
      }
      if (body["notes"] !== undefined) {
        if (typeof body["notes"] !== "string" || body["notes"].length > 1000) {
          throw new ApiError("Notes must be 1,000 characters or fewer.", 400);
        }
        patch["notes"] = body["notes"].trim();
      }
      if (body["reviewAt"] !== undefined) {
        if (
          typeof body["reviewAt"] !== "string" ||
          (body["reviewAt"] !== "" && !Number.isFinite(Date.parse(body["reviewAt"])))
        ) {
          throw new ApiError("The reminder date is invalid.", 400);
        }
        patch["reviewAt"] = body["reviewAt"] ? new Date(body["reviewAt"]).toISOString() : "";
      }
      if (!Object.keys(patch).length) throw new ApiError("No purchase changes were provided.", 400);

      const existing = await purchases.findOne({ _id: purchaseId, userId: user.id });
      if (!existing) throw new ApiError("Purchase not found.", 404);
      const now = new Date().toISOString();
      const activity: { id: string; message: string; createdAt: string }[] = [];
      if (patch["status"] && patch["status"] !== existing["status"]) {
        activity.push({
          id: randomUUID(),
          message: `Workspace status changed to ${patch["status"]}.`,
          createdAt: now,
        });
        await notifications.insertOne({
          _id: randomUUID(),
          userId: user.id,
          type: "purchase",
          title: "Workspace updated",
          message: `${existing["productName"]} is now marked ${patch["status"]}.`,
          href: "/dashboard#lm-my-databases",
          createdAt: now,
          read: false,
        });
      }
      if (patch["reviewAt"] !== undefined && patch["reviewAt"] !== existing["reviewAt"]) {
        activity.push({
          id: randomUUID(),
          message: patch["reviewAt"]
            ? `Review reminder set for ${new Date(String(patch["reviewAt"])).toLocaleString("en-IN")}.`
            : "Review reminder cleared.",
          createdAt: now,
        });
        if (patch["reviewAt"]) {
          await notifications.insertOne({
            _id: randomUUID(),
            userId: user.id,
            type: "reminder",
            title: "Review reminder scheduled",
            message: `Reminder saved for ${existing["productName"]}.`,
            href: "/dashboard#lm-my-databases",
            createdAt: now,
            read: false,
          });
        }
      }
      if (patch["notes"] !== undefined && patch["notes"] !== existing["notes"]) {
        activity.push({ id: randomUUID(), message: "Personal notes updated.", createdAt: now });
      }
      await purchases.updateOne({ _id: purchaseId, userId: user.id }, [
        {
          $set: {
            ...patch,
            updatedAt: now,
            ...(activity.length
              ? { activity: { $concatArrays: [{ $ifNull: ["$activity", []] }, activity] } }
              : {}),
          },
        },
      ]);
      return NextResponse.json({ ok: true });
    }

    if (body["action"] === "markNotificationRead" || body["action"] === "deleteNotification") {
      if (typeof body["notificationId"] !== "string") {
        throw new ApiError("A notification ID is required.", 400);
      }
      if (body["action"] === "markNotificationRead") {
        await notifications.updateOne(
          { _id: body["notificationId"], userId: user.id },
          { $set: { read: true } },
        );
      } else {
        await notifications.deleteOne({ _id: body["notificationId"], userId: user.id });
      }
      return NextResponse.json({ ok: true });
    }

    if (body["action"] === "markAllNotificationsRead") {
      await notifications.updateMany({ userId: user.id, read: false }, { $set: { read: true } });
      return NextResponse.json({ ok: true });
    }

    throw new ApiError("Unknown workspace action.", 400);
  } catch (error) {
    return apiErrorResponse(error);
  }
}
