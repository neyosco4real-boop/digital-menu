"use client";

import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || "",
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ""
);

interface MenuItem {
  id: string;
  title: string;
  price: number;
  category: string;
  image_url?: string | null;
  description?: string | null;
}

interface CartItem {
  id: string;
  title: string;
  price: number;
  quantity: number;
}

export default function CustomerMenuView() {
  const params = useParams();
  const tableId = (params?.slug as string) || (params?.table as string) || "1";

  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [activeCategory, setActiveCategory] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [isPlacingOrder, setIsPlacingOrder] = useState<boolean>(false);
  const [orderSuccess, setOrderSuccess] = useState<boolean>(false);

  const fetchMenu = async () => {
    const { data } = await supabase.from("menu_items").select("*").order("created_at", { ascending: false });
    if (data) setMenuItems(data as MenuItem[]);
    setLoading(false);
  };

  useEffect(() => {
    fetchMenu();

    const channel = supabase
      .channel("realtime-customer-menu")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "menu_items" },
        () => fetchMenu()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const addToCart = (item: MenuItem) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.id === item.id);
      if (existing) {
        return prev.map((i) => (i.id === item.id ? { ...i, quantity: i.quantity + 1 } : i));
      }
      return [...prev, { id: item.id, title: item.title, price: item.price, quantity: 1 }];
    });
  };

  const totalAmount = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);

  const handlePlaceOrder = async () => {
    if (cart.length === 0) return;
    setIsPlacingOrder(true);

    const orderPayload = {
      table_number: tableId,
      items: cart,
      total_price: totalAmount,
      status: "Pending",
    };

    const { error } = await supabase.from("orders").insert([orderPayload]);

    setIsPlacingOrder(false);
    if (!error) {
      setCart([]);
      setOrderSuccess(true);
      setTimeout(() => setOrderSuccess(false), 5000);
    }
  };

  const filteredItems = menuItems.filter((i) => {
    const matchesCategory =
      activeCategory === "ALL" || (i.category || "Restaurant").toUpperCase() === activeCategory;
    const matchesSearch =
      i.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (i.description && i.description.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesCategory && matchesSearch;
  });

  return (
    <div className="min-h-screen bg-[#030406] text-white font-sans selection:bg-amber-500/30 pb-28 overflow-x-hidden">
      {/* Animated Header Section with Orbit */}
      <header className="relative py-12 text-center border-b border-neutral-900 bg-gradient-to-b from-[#0b0c12] to-[#030406] overflow-hidden">
        
        {/* Orbital Gold Background Ring */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="relative w-64 h-64 sm:w-80 sm:h-80 rounded-full border border-amber-500/30 shadow-[0_0_50px_rgba(245,158,11,0.15)] animate-[spin_18s_linear_infinite] rotate-12 flex items-center justify-center">
            {/* Inner Tilted Ring */}
            <div className="absolute inset-2 rounded-full border border-dashed border-amber-400/20 rotate-45"></div>
            {/* Glowing Orbit Nodes */}
            <div className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-3 h-3 bg-amber-400 rounded-full shadow-[0_0_12px_#f59e0b]"></div>
            <div className="absolute -bottom-1 left-1/3 w-2 h-2 bg-amber-300 rounded-full shadow-[0_0_8px_#f59e0b]"></div>
          </div>
        </div>

        {/* Foreground Title Text */}
        <div className="relative z-10 max-w-sm mx-auto px-4">
          <span className="text-[10px] font-black tracking-[0.35em] uppercase text-amber-500/90 mb-2 block flex items-center justify-center gap-1.5">
            <span>◆</span> EXCLUSIVE EXPERIENCE <span>◆</span>
          </span>
          <h1 className="text-3xl sm:text-4xl font-black tracking-[0.25em] text-transparent bg-clip-text bg-gradient-to-b from-amber-200 via-amber-400 to-amber-600 uppercase leading-none drop-shadow-md">
            LUXURY
          </h1>
          <h1 className="text-3xl sm:text-4xl font-black tracking-[0.25em] text-transparent bg-clip-text bg-gradient-to-b from-amber-200 via-amber-400 to-amber-600 uppercase mt-1 leading-none drop-shadow-md">
            LOUNGE
          </h1>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 mt-6">
        <div className="bg-[#0b0c12] border border-neutral-800 p-4 rounded-2xl flex items-center justify-between mb-6 shadow-xl">
          <div className="flex items-center gap-3">
            <span className="bg-amber-500/10 text-amber-400 border border-amber-500/30 px-3 py-1 rounded-xl text-xs font-black uppercase">
              TABLE / SUITE #{tableId}
            </span>
            <h2 className="text-sm font-black uppercase tracking-wider text-white">OUR MENU</h2>
          </div>

          <button
            onClick={fetchMenu}
            className="bg-[#12141e] hover:bg-neutral-800 text-neutral-300 border border-neutral-800 px-3 py-1 rounded-xl text-xs font-bold transition-all"
          >
            🔄 Refresh
          </button>
        </div>

        {/* Category Controls & Search Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-8">
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {["ALL", "RESTAURANT", "BAR", "HOTEL"].map((cat) => (
              <button
                key={cat}
                onClick={() => setActiveCategory(cat)}
                className={`px-4 py-1.5 rounded-xl text-xs font-black uppercase transition-all border ${
                  activeCategory === cat
                    ? "bg-amber-500 text-black border-amber-400 shadow-[0_0_12px_rgba(245,158,11,0.3)]"
                    : "bg-[#0b0c12] text-neutral-400 border-neutral-800"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="relative w-36 sm:w-44 ml-auto">
            <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-500 text-[10px]">🔍</span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search..."
              className="w-full bg-[#0b0c12] border border-neutral-800 rounded-xl py-1.5 pl-7 pr-6 text-xs text-white placeholder-neutral-500 outline-none focus:border-amber-500/60 transition-all"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-white text-[10px]"
              >
                ✕
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <div className="text-center py-16 text-amber-500/70 text-xs font-black uppercase tracking-widest animate-pulse">
            Loading Luxury Menu...
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="text-center py-12 bg-[#0b0c12] border border-neutral-800 rounded-2xl text-neutral-500 text-xs font-bold uppercase tracking-widest">
            {searchQuery ? `No items matching "${searchQuery}"` : "No items available in this category"}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredItems.map((item) => (
              <div
                key={item.id}
                className="bg-[#0b0c12] border border-neutral-800 hover:border-amber-500/50 p-4 rounded-2xl flex flex-col justify-between shadow-xl transition-all"
              >
                <div>
                  {item.image_url ? (
                    <img
                      src={item.image_url}
                      alt={item.title}
                      className="w-full h-40 rounded-xl object-cover border border-neutral-800 mb-3"
                    />
                  ) : (
                    <div className="w-full h-40 rounded-xl bg-[#12141e] border border-neutral-800 flex items-center justify-center text-3xl mb-3">
                      🍽️
                    </div>
                  )}

                  <h3 className="font-bold text-sm text-white truncate">{item.title}</h3>
                  <p className="font-black text-amber-400 text-base font-mono mt-1">
                    ₦{(item.price || 0).toLocaleString()}
                  </p>
                </div>

                <button
                  onClick={() => addToCart(item)}
                  className="mt-4 bg-amber-500 hover:bg-amber-400 text-black py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all"
                >
                  + Add to Order
                </button>
              </div>
            ))}
          </div>
        )}
      </main>

      {cart.length > 0 && (
        <div className="fixed bottom-4 left-4 right-4 max-w-xl mx-auto z-40">
          <div className="bg-[#0b0c12]/95 backdrop-blur-xl border border-amber-500/40 p-4 rounded-2xl shadow-2xl flex items-center justify-between gap-4">
            <div>
              <span className="text-[10px] font-black uppercase text-amber-400 block">
                {cart.reduce((s, i) => s + i.quantity, 0)} Items Selected
              </span>
              <span className="text-lg font-black text-white font-mono">
                ₦{totalAmount.toLocaleString()}
              </span>
            </div>

            <button
              onClick={handlePlaceOrder}
              disabled={isPlacingOrder}
              className="bg-amber-500 hover:bg-amber-400 text-black px-6 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all shadow-[0_0_15px_rgba(245,158,11,0.4)]"
            >
              {isPlacingOrder ? "Sending..." : "Submit Order"}
            </button>
          </div>
        </div>
      )}

      {orderSuccess && (
        <div className="fixed top-4 left-4 right-4 max-w-sm mx-auto z-50 bg-emerald-500 text-black p-3.5 rounded-2xl font-black text-xs uppercase text-center shadow-2xl animate-bounce">
          🎉 ORDER SENT TO BAR / KITCHEN SUCCESSFULLY!
        </div>
      )}
    </div>
  );
}
