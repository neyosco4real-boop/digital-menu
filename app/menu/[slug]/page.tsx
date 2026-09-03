"use client";

import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import { createClient } from "@supabase/supabase-js";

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

interface CartItem extends MenuItem {
  quantity: number;
}

export default function CustomerMenuPage() {
  const params = useParams();
  const tableNumber = (params?.slug as string) || "1";

  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [activeCategory, setActiveCategory] = useState<string>("All");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(false);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [orderSuccess, setOrderSuccess] = useState<boolean>(false);

  useEffect(() => {
    async function fetchMenu() {
      const { data, error } = await supabase.from("menu_items").select("*");
      if (!error && data) {
        setMenuItems(data as MenuItem[]);
      }
      setLoading(false);
    }
    fetchMenu();
  }, []);

  const defaultCategories = ["All", "Restaurant", "Bar", "Hotel"];
  const cleanedDbCategories = menuItems
    .map((item) => item.category?.trim())
    .filter(Boolean)
    .map((cat) => cat.charAt(0).toUpperCase() + cat.slice(1).toLowerCase());

  const categories = Array.from(new Set([...defaultCategories, ...cleanedDbCategories]));

  const filteredItems = menuItems.filter((item) => {
    const matchesCategory =
      activeCategory === "All" ||
      item.category?.trim().toLowerCase() === activeCategory.toLowerCase();

    const matchesSearch =
      item.title?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.description?.toLowerCase().includes(searchQuery.toLowerCase());

    return matchesCategory && matchesSearch;
  });

  const addToCart = (item: MenuItem) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.id === item.id);
      if (existing) {
        return prev.map((i) => (i.id === item.id ? { ...i, quantity: i.quantity + 1 } : i));
      }
      return [...prev, { ...item, quantity: 1 }];
    });
  };

  const handlePlaceOrder = async () => {
    if (cart.length === 0) return;
    setIsSubmitting(true);

    const totalPrice = cart.reduce((acc, item) => acc + item.price * item.quantity, 0);

    const orderPayload = {
      table_number: tableNumber,
      items: cart,
      total_price: totalPrice,
      status: "Pending",
    };

    const { error } = await supabase.from("orders").insert([orderPayload]);

    setIsSubmitting(false);

    if (!error) {
      setOrderSuccess(true);
      setCart([]);
      setTimeout(() => setOrderSuccess(false), 5000);
    } else {
      alert("Failed to send order. Please try again.");
    }
  };

  return (
    <div className="min-h-screen bg-[#020203] text-white font-sans selection:bg-amber-500/30 pb-32 relative overflow-hidden">
      {/* Dynamic Ambient Luxury Lighting Background */}
      <div className="fixed inset-0 pointer-events-none z-0">
        <div className="absolute -top-40 left-1/2 -translate-x-1/2 w-[600px] h-[600px] bg-gradient-to-b from-amber-500/15 to-amber-700/5 rounded-full blur-[140px] animate-pulse" />
        <div className="absolute top-1/3 -left-40 w-96 h-96 bg-amber-600/10 rounded-full blur-[120px]" />
        <div className="absolute top-2/3 -right-40 w-96 h-96 bg-amber-400/10 rounded-full blur-[120px]" />
      </div>

      {/* Floating Success Banner */}
      {orderSuccess && (
        <div className="fixed top-4 left-4 right-4 max-w-md mx-auto z-50 bg-gradient-to-r from-emerald-600 to-emerald-500 text-white font-black text-xs uppercase tracking-widest text-center py-3 px-6 rounded-2xl shadow-[0_10px_30px_rgba(16,185,129,0.3)] border border-emerald-400/30 backdrop-blur-xl animate-bounce">
          ✨ Order Sent for Suite #{tableNumber}!
        </div>
      )}

      <div className="relative z-10 max-w-5xl mx-auto px-4 pt-6">
        {/* Top VIP Suite Badge */}
        <div className="flex items-center justify-between mb-6">
          <span className="bg-[#0e0f17]/80 text-amber-400 border border-amber-500/30 px-3.5 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest flex items-center gap-2 backdrop-blur-xl shadow-[0_4px_20px_rgba(0,0,0,0.5)]">
            <span className="w-2 h-2 rounded-full bg-amber-400 shadow-[0_0_10px_#f59e0b] animate-ping" />
            VIP Suite #{tableNumber}
          </span>
          <span className="text-[9px] font-black uppercase tracking-[0.2em] text-neutral-500">
            Exclusive Dining
          </span>
        </div>

        {/* Header Branding */}
        <div className="text-center mb-8 relative">
          <div className="inline-block relative">
            <span className="text-[10px] font-black uppercase tracking-[0.4em] text-amber-400/90 block mb-1">
              • THE PRIVÉ COLLECTION •
            </span>
            <h1 className="text-3xl sm:text-4xl font-black tracking-[0.15em] text-transparent bg-clip-text bg-gradient-to-r from-amber-100 via-amber-300 to-amber-500 uppercase drop-shadow-[0_0_25px_rgba(245,158,11,0.4)]">
              LUXURY MENU
            </h1>
          </div>
          <div className="flex items-center justify-center gap-3 mt-2">
            <div className="w-10 h-[1px] bg-gradient-to-r from-transparent to-amber-500/60" />
            <div className="w-1.5 h-1.5 rounded-full bg-amber-400 shadow-[0_0_8px_#f59e0b]" />
            <div className="w-10 h-[1px] bg-gradient-to-l from-transparent to-amber-500/60" />
          </div>
        </div>

        {/* Category & Search Navigation Bar with right-side padding fix */}
        <div className="flex items-center justify-between gap-3 overflow-x-auto pb-3 pr-4 no-scrollbar">
          {/* Category Pills */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setActiveCategory(cat)}
                className={`px-4 py-2 rounded-2xl text-[11px] font-black uppercase tracking-wider whitespace-nowrap transition-all duration-300 shrink-0 backdrop-blur-xl border ${
                  activeCategory.toLowerCase() === cat.toLowerCase()
                    ? "bg-gradient-to-r from-amber-500 to-amber-400 text-black border-amber-300 shadow-[0_0_20px_rgba(245,158,11,0.5)] scale-[1.02]"
                    : "bg-[#0b0c12]/70 text-neutral-400 border-neutral-800/80 hover:border-amber-500/40 hover:text-white"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Right Inline Glassmorphic Search */}
          <div className="shrink-0 ml-auto pl-2">
            {isSearchOpen ? (
              <div className="flex items-center gap-2 bg-[#0b0c12]/90 border border-amber-500/60 rounded-2xl px-3 py-1.5 backdrop-blur-2xl transition-all shadow-[0_0_15px_rgba(245,158,11,0.2)] w-40 sm:w-56">
                <span className="text-amber-400 text-xs">🔍</span>
                <input
                  type="text"
                  placeholder="Search item..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="bg-transparent text-xs text-white placeholder-neutral-500 outline-none w-full font-medium"
                  autoFocus
                />
                <button
                  onClick={() => {
                    setIsSearchOpen(false);
                    setSearchQuery("");
                  }}
                  className="text-neutral-400 hover:text-white text-xs font-bold"
                >
                  ✕
                </button>
              </div>
            ) : (
              <button
                onClick={() => setIsSearchOpen(true)}
                className="bg-[#0b0c12]/70 hover:bg-[#0b0c12] border border-neutral-800 hover:border-amber-500/50 px-3.5 py-2 rounded-2xl text-neutral-300 hover:text-amber-400 backdrop-blur-xl transition-all duration-300 flex items-center gap-2 text-[11px] font-black uppercase tracking-wider"
              >
                <span>🔍</span>
                <span className="hidden sm:inline">Search</span>
              </button>
            )}
          </div>
        </div>

        {/* 2-Column Responsive Luxury Grid */}
        <div className="mt-4">
          {loading ? (
            <div className="text-center py-20 text-amber-400/80 text-xs font-black uppercase tracking-[0.3em] animate-pulse">
              Curating Luxury Experience...
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="text-center py-16 bg-[#0a0b10]/60 backdrop-blur-2xl border border-neutral-800/80 rounded-3xl text-neutral-500 text-xs font-bold uppercase tracking-widest">
              No items available in this selection
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5">
              {filteredItems.map((item) => (
                <div
                  key={item.id}
                  className="group relative bg-[#090a0f]/80 backdrop-blur-2xl border border-neutral-800/80 p-3 rounded-3xl flex flex-col justify-between shadow-[0_10px_30px_rgba(0,0,0,0.8)] hover:border-amber-500/40 hover:shadow-[0_10px_35px_rgba(245,158,11,0.15)] transition-all duration-300 hover:-translate-y-1 overflow-hidden"
                >
                  {/* Subtle Card Glow Overlay */}
                  <div className="absolute top-0 right-0 -mr-16 -mt-16 w-32 h-32 bg-amber-500/10 rounded-full blur-2xl group-hover:bg-amber-500/20 transition-all pointer-events-none" />

                  <div>
                    {/* Fixed aspect ratio 4:3 wrapper */}
                    {item.image_url ? (
                      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl mb-2.5 border border-neutral-800/80 bg-[#10121a]">
                        <img
                          src={item.image_url}
                          alt={item.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#090a0f]/80 via-transparent to-transparent opacity-60" />
                      </div>
                    ) : (
                      <div className="aspect-[4/3] w-full rounded-2xl bg-[#10121a] border border-neutral-800/80 flex items-center justify-center text-3xl mb-2.5">
                        🥂
                      </div>
                    )}

                    {/* Single line clamped title for vertical alignment */}
                    <h3 className="font-bold text-xs sm:text-sm text-white line-clamp-1 leading-tight tracking-wide group-hover:text-amber-200 transition-colors">
                      {item.title}
                    </h3>
                    {item.description && (
                      <p className="text-neutral-400 text-[10px] line-clamp-1 mt-1 leading-relaxed font-normal">
                        {item.description}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-1 mt-3 pt-2.5 border-t border-neutral-800/60">
                    <p className="font-black text-amber-400 text-xs sm:text-sm font-mono tracking-tight truncate">
                      ₦{(item.price || 0).toLocaleString()}
                    </p>
                    <button
                      onClick={() => addToCart(item)}
                      className="bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 text-black px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all duration-300 shrink-0 shadow-[0_0_12px_rgba(245,158,11,0.3)] active:scale-95"
                    >
                      + Add
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Floating Gold Order Bar */}
      {cart.length > 0 && (
        <div className="fixed bottom-6 left-4 right-4 max-w-lg mx-auto z-40 bg-[#090a0f]/95 backdrop-blur-2xl border border-amber-500/50 p-3.5 rounded-3xl shadow-[0_20px_50px_rgba(0,0,0,0.9)] flex items-center justify-between gap-4">
          <div className="pl-1">
            <span className="text-[9px] font-black uppercase tracking-widest text-neutral-400 block">
              {cart.reduce((a, b) => a + b.quantity, 0)} Selected
            </span>
            <span className="font-black text-amber-300 text-base font-mono">
              ₦{cart.reduce((acc, item) => acc + item.price * item.quantity, 0).toLocaleString()}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setCart([])}
              className="bg-neutral-900 hover:bg-neutral-800 text-neutral-400 px-3 py-2 rounded-2xl text-[10px] font-black uppercase tracking-wider border border-neutral-800"
            >
              Clear
            </button>
            <button
              onClick={handlePlaceOrder}
              disabled={isSubmitting}
              className="bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 hover:opacity-90 text-black px-5 py-2 rounded-2xl text-[11px] font-black uppercase tracking-widest transition-all duration-300 shadow-[0_0_20px_rgba(245,158,11,0.4)] active:scale-95"
            >
              {isSubmitting ? "Sending..." : "Order Now →"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
