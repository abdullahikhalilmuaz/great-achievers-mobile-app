import AsyncStorage from "@react-native-async-storage/async-storage";
import { parentService } from "./parent";

export type PendingPayment = {
  reference: string;
  invoiceId: string;
  amountKobo: number;
  createdAt: string;
};

export type VerificationOutcome = {
  definitive: boolean;
  success: boolean;
  needsReview?: boolean;
  status?: string;
  message?: string;
};

const PENDING_PAYMENT_KEY = "great-achievers:pending-payment";
const verificationInFlight = new Map<string, Promise<VerificationOutcome>>();

// Serialize reads/writes so a late cleanup cannot delete a newer payment
// saved by another screen or recovery task in the same app runtime.
let storageQueue: Promise<unknown> = Promise.resolve();

function enqueueStorageOperation<T>(operation: () => Promise<T>): Promise<T> {
  const result = storageQueue.then(operation, operation);
  storageQueue = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

async function readPendingPayment(): Promise<PendingPayment | null> {
  try {
    const raw = await AsyncStorage.getItem(PENDING_PAYMENT_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed.reference !== "string" ||
      !parsed.reference.trim() ||
      typeof parsed.invoiceId !== "string" ||
      !parsed.invoiceId.trim()
    ) {
      return null;
    }

    return {
      reference: parsed.reference.trim(),
      invoiceId: parsed.invoiceId,
      amountKobo: Number(parsed.amountKobo) || 0,
      createdAt: typeof parsed.createdAt === "string" ? parsed.createdAt : "",
    };
  } catch {
    return null;
  }
}

export function getPendingPayment(): Promise<PendingPayment | null> {
  return enqueueStorageOperation(readPendingPayment);
}

export function savePendingPayment(pending: PendingPayment): Promise<void> {
  const reference = String(pending.reference || "").trim();
  const invoiceId = String(pending.invoiceId || "").trim();

  if (
    !reference ||
    !invoiceId ||
    !Number.isSafeInteger(pending.amountKobo) ||
    pending.amountKobo <= 0
  ) {
    return Promise.reject(new Error("Invalid pending payment details."));
  }

  const normalized: PendingPayment = {
    ...pending,
    reference,
    invoiceId,
  };

  return enqueueStorageOperation(async () => {
    await AsyncStorage.setItem(PENDING_PAYMENT_KEY, JSON.stringify(normalized));
  });
}

/**
 * Delete a pending payment only when the stored reference is still the one
 * that was verified. This prevents a late result for payment A from deleting
 * a newer payment B.
 */
export function clearPendingPayment(
  expectedReference: string,
): Promise<boolean> {
  const expected = String(expectedReference || "").trim();
  if (!expected) return Promise.resolve(false);

  return enqueueStorageOperation(async () => {
    const current = await readPendingPayment();
    if (!current || current.reference !== expected) return false;

    await AsyncStorage.removeItem(PENDING_PAYMENT_KEY);
    return true;
  });
}

export function verifyPendingPayment(
  reference: string,
): Promise<VerificationOutcome> {
  const key = reference.trim();
  if (!key) {
    return Promise.resolve({
      definitive: false,
      success: false,
      message: "Payment reference is missing.",
    });
  }

  const existing = verificationInFlight.get(key);
  if (existing) return existing;

  const promise = (async (): Promise<VerificationOutcome> => {
    try {
      const verification = await parentService.verifyPayment(key);
      const status = String(verification?.status || "").toLowerCase();
      const success = Boolean(verification?.success);
      const needsReview = Boolean(verification?.needsReview);

      if (success) {
        return {
          definitive: true,
          success: true,
          needsReview,
          status: status || undefined,
          message: verification?.message,
        };
      }

      if (["failed", "abandoned", "cancelled", "reversed"].includes(status)) {
        return {
          definitive: true,
          success: false,
          needsReview: false,
          status: status || undefined,
          message: verification?.message,
        };
      }

      return {
        definitive: false,
        success: false,
        needsReview: false,
        status: status || undefined,
        message: verification?.message,
      };
    } catch (error: any) {
      const remoteStatus = String(
        error?.response?.data?.status || "",
      ).toLowerCase();

      if (
        ["failed", "abandoned", "cancelled", "reversed"].includes(remoteStatus)
      ) {
        return {
          definitive: true,
          success: false,
          needsReview: false,
          status: remoteStatus,
          message:
            error?.response?.data?.message ||
            "Paystack confirmed that this payment was unsuccessful.",
        };
      }

      return {
        definitive: false,
        success: false,
        needsReview: false,
        status: remoteStatus || undefined,
        message:
          error?.response?.data?.message ||
          error?.message ||
          "Payment verification is temporarily unavailable. Your payment session has been retained.",
      };
    }
  })();

  verificationInFlight.set(key, promise);

  const cleanup = () => {
    if (verificationInFlight.get(key) === promise) {
      verificationInFlight.delete(key);
    }
  };
  void promise.then(cleanup, cleanup);

  return promise;
}
