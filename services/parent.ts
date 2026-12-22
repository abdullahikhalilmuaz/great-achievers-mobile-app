import api from "./api";

export type Child = {
  _id: string;
  firstName: string;
  lastName: string;
  middleName?: string;
  admissionNumber: string;
  gender?: string;
  dateOfBirth?: string;
  admissionDate?: string;
  status?: string;
  classId?:
    | {
        _id?: string;
        name?: string;
        level?: string;
        arm?: string;
      }
    | string;
};

export type ParentDetails = {
  guardianId: string;
  name: string;
  email?: string;
  phone?: string;
  relationship?: string;
};

export type Invoice = {
  _id: string;
  createdAt?: string;
  invoiceNumber?: string;
  academicSession?: string;
  term?: string;
  totalAmount: number;
  amountPaid: number;
  balance: number;
  status: string;
  studentId?:
    | {
        firstName: string;
        lastName: string;
        admissionNumber?: string;
      }
    | string;
};

export type PaymentStudent = {
  firstName?: string;
  middleName?: string;
  lastName?: string;
  admissionNumber?: string;
};

export type ParentPayment = {
  _id: string;
  reference: string;
  gateway: string;
  paymentMethod?: string;
  amount: number;
  currency?: string;
  status: string;
  channel?: string;
  receiptNumber?: string;
  gatewayTransactionId?: string;
  paidAt?: string | null;
  createdAt: string;
  needsReview?: boolean;
  amountPaidBefore?: number;
  amountPaidAfter?: number;
  balanceAfter?: number;
  student?: PaymentStudent | string | null;
  invoice?:
    | {
        invoiceNumber?: string;
        academicSession?: string;
        term?: string;
        totalAmount?: number;
        amountPaid?: number;
        balance?: number;
      }
    | string
    | null;
};

export type AttendanceRecord = {
  _id: string;
  date: string;
  status: "present" | "absent" | "late" | "excused";
  studentId?: PaymentStudent | string;
  classId?:
    | {
        name?: string;
      }
    | string;
};

export type AttendanceFilters = {
  studentId?: string;
  from?: string;
  to?: string;
};

export const parentService = {
  getChildren: async () => {
    const response = await api.get("/parent/children");

    return response.data.data as {
      parent: ParentDetails;
      children: Child[];
    };
  },

  getInvoices: async () => {
    const response = await api.get("/parent/invoices");

    return response.data.data as {
      invoices: Invoice[];
      summary: {
        billed: number;
        paid: number;
        balance: number;
      };
    };
  },

  getPayments: async (): Promise<ParentPayment[]> => {
    const response = await api.get("/parent/payments");
    return response.data.data || [];
  },

  getAttendance: async (filters: AttendanceFilters = {}) => {
    const response = await api.get("/parent/attendance", {
      params: {
        ...(filters.studentId ? { studentId: filters.studentId } : {}),
        ...(filters.from ? { from: filters.from } : {}),
        ...(filters.to ? { to: filters.to } : {}),
      },
    });

    return response.data.data as {
      records: AttendanceRecord[];
      summary: {
        total: number;
        present: number;
        absent: number;
        late: number;
        excused: number;
        attendanceRate: number;
      };
    };
  },

  initializePayment: async (invoiceId: string, amountKobo: number) => {
    const response = await api.post("/parent/payments/initialize", {
      invoiceId,
      amount: amountKobo,
      clientPlatform: "mobile",
    });

    return response.data;
  },

  verifyPayment: async (reference: string) => {
    const response = await api.get(
      `/parent/payments/verify/${encodeURIComponent(reference)}`,
    );

    return response.data;
  },
};


