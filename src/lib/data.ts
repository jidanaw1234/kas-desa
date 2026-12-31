export type Transaction = {
  id: number; name: string; date: string; category: string; categoryId: number;
  type: "Pemasukan" | "Pengeluaran"; amount: number;
  status: "Lunas" | "Menunggu" | "Belum bayar" | "Dibatalkan"; method: string;
  userId: number | null; period: string | null; paidAt: string | null;
};
export type Category = { id: number; name: string; type: "Pemasukan" | "Pengeluaran" };
export type User = { id: number; name: string; username: string; role: "Warga" | "Bendahara" };
export type Audit = { id: number; actor: string; action: string; entryId: number | null; details: string; createdAt: string };
export type AppState = {
  user: User; rows: Transaction[]; categories: Category[]; users: User[]; audit: Audit[];
  totals: { income: number; expense: number; balance: number }; onlinePayments: boolean;
};
export type Mutation = (path: string, input: Record<string, unknown>) => Promise<void>;
export const localDate = () => new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit",
}).format(new Date());
export const periodLabel = (period: string) => new Date(`${period}-01T00:00:00`).toLocaleDateString("id-ID", { month: "long", year: "numeric" });
