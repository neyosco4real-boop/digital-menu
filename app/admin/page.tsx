"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || "",
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ""
);

interface Order {
  id: string;
  table_number: string;
  items: { id: string; title: string; price: number; quantity: number }[];
  total_price: number;
  status: string;
  created_at: string;
}

export default function AdminDashboard() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const fetchOrders = async () => {
    const { data } = await supabase
      .from("orders")
      .select("*")
      .order("created_at", { ascending: false });
    if (data) setOrders(data as Order[]);
    setLoading(false);
  };

  useEffect(() => {
    fetchOrders();

    const channel = supabase
      .channel("realtime-admin-orders")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "orders" },
        () => fetchOrders()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const updateOrderStatus = async (orderId: string, status: string) => {
    await supabase.from("orders").update({ status }).eq("id", orderId);
    fetchOrders();
  };

  return (
    <div className="min-h-screen bg-[#030406] text-white p-4 sm:p-8 font-sans">
      <div className="max-w-5xl mx-auto">
        {/* Navigation Bar with Customer Menu Preview Link */}
        <header className="flex flex-wrap items-center justify-between gap-4 pb-6 mb-8 border-b border-neutral-800">
          <div>
            <span className="text-[10px] font-black tracking-[0.3em] uppercase text-amber-500/80 block">
              MANAGEMENT DASHBOARD
            </span>
            <h1 className="text-2xl font-black text-amber-400 uppercase tracking-widest">
              LUXURY LOUNGE ADMIN
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/menu"
              target="_blank"
              className="bg-[#12141e] hover:bg-neutral-800 text-amber-400 border border-amber-500/30 px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 shadow-lg"
            >
              👁️ Preview Customer Menu
            </Link>
            <Link
              href="/admin/menu"
              className="bg-amber-500 hover:bg-amber-400 text-black px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all shadow-[0_0_12px_rgba(245,158,11,0.3)]"
            >
              ⚙️ Manage Items
            </Link>
          </div>
        </header>

        {/* Orders Feed */}
        <main>
          <h2 className="text-sm font-black uppercase tracking-widest text-neutral-400 mb-4">
            Live Customer Orders
          </h2>

          {loading ? (
            <div className="text-center py-12 text-amber-500/70 text-xs font-black uppercase tracking-widest animate-pulse">
              Loading Orders...
            </div>
          ) : orders.length === 0 ? (
            <div className="text-center py-12 bg-[#0b0c12] border border-neutral-800 rounded-2xl text-neutral-500 text-xs font-bold uppercase tracking-widest">
              No orders placed yet
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {orders.map((order) => (
                <div
                  key={order.id}
                  className="bg-[#0b0c12] border border-neutral-800 p-5 rounded-2xl shadow-xl flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between mb-3 border-b border-neutral-800/60 pb-3">
                      <span className="bg-amber-500/10 text-amber-400 border border-amber-500/30 px-3 py-1 rounded-xl text-xs font-black uppercase">
                        TABLE #{order.table_number}
                      </span>
                      <span
                        className={`text-[10px] font-black uppercase px-2.5 py-1 rounded-lg border ${
                          order.status === "Pending"
                            ? "bg-amber-500/20 text-amber-300 border-amber-500/40 animate-pulse"
                            : order.status === "Completed"
                            ? "bg-emerald-500/20 text-emerald-400 border-emerald-500/40"
                            : "bg-red-500/20 text-red-400 border-red-500/40"
                        }`}
                      >
                        {order.status}
                      </span>
                    </div>

                    <div className="space-y-2 mb-4">
                      {order.items?.map((item, idx) => (
                        <div
                          key={idx}
                          className="flex justify-between text-xs font-medium text-neutral-300"
                        >
                          <span>
                            {item.quantity}x {item.title}
                          </span>
                          <span className="font-mono text-amber-400">
                            ₦{(item.price * item.quantity).toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-neutral-800/60 flex items-center justify-between">
                    <div>
                      <span className="text-[10px] text-neutral-500 uppercase block font-bold">
                        Total Amount
                      </span>
                      <span className="text-base font-black text-white font-mono">
                        ₦{(order.total_price || 0).toLocaleString()}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {order.status !== "Completed" && (
                        <button
                          onClick={() => updateOrderStatus(order.id, "Completed")}
                          className="bg-emerald-500 hover:bg-emerald-400 text-black px-3 py-1.5 rounded-xl text-[10px] font-black uppercase transition-all"
                        >
                          Complete
                        </button>
                      )}
                      {order.status !== "Cancelled" && (
                        <button
                          onClick={() => updateOrderStatus(order.id, "Cancelled")}
                          className="bg-neutral-800 hover:bg-neutral-700 text-neutral-300 px-3 py-1.5 rounded-xl text-[10px] font-black uppercase transition-all"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
