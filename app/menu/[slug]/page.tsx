"use client";

import { useState, useEffect } from "react";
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

export default function CustomerMenuPage({ params }: { params: { slug: string } }) {
  const tableNumber = params.slug || "1";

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

  // Standardized unique categories logic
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
    <div className="min-h-screen bg-[#030406] text-white font-sans selection:bg-amber-500/30 pb-28 relative overflow-hidden">
      {/* Background Orbit Ambient Glow */}
      <div className="fixed inset-0 pointer-events-none z-0">
        <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[500px] h-[500px] bg-amber-500/10 rounded-full blur-[120px] animate-pulse" />
        <div className="absolute top-1/4 -left-32 w-80 h-80 bg-amber-600/10 rounded-full blur-[100px]" />
        <div className="absolute top-1/2 -right-32 w-80 h-80 bg-amber-400/10 rounded-full blur-[100px]" />
      </div>

      {orderSuccess && (
        <div className="fixed top-0 left-0 right-0 z-50 bg-emerald-500 text-black font-black text-xs uppercase tracking-widest text-center py-2.5 px-4 animate-bounce">
          🎉 Your order has been placed successfully!
        </div>
      )}

      <div className="relative z-10 max-w-5xl mx-auto px-3 pt-6">
        {/* Top Indicator */}
        <div className="flex items-center justify-start mb-4">
          <span className="bg-amber-500/10 text-amber-400 border border-amber-500/30 px-3 py-1.5 rounded-xl text-[11px] font-black uppercase whitespace-nowrap flex items-center gap-1.5 backdrop-blur-md">
            <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping" />
            Suite #{tableNumber}
          </span>
        </div>

        {/* Centered Header */}
        <div className="text-center mb-6 relative">
          <span className="text-[9px] font-black uppercase tracking-[0.3em] text-amber-500/80 block mb-0.5">
            LUXURY LOUNGE
          </span>
          <h1 className="text-2xl sm:text-3xl font-black tracking-widest text-transparent bg-clip-text bg-gradient-to-r from-amber-200 via-amber-400 to-amber-500 uppercase drop-shadow-[0_0_20px_rgba(245,158,11,0.3)]">
            OUR MENU
          </h1>
          <div className="flex items-center justify-center gap-2 mt-1.5">
            <div className="w-6 h-[1px] bg-gradient-to-r from-transparent to-amber-500/50" />
            <div className="w-1 h-1 rounded-full bg-amber-500" />
            <div className="w-6 h-[1px] bg-gradient-to-l from-transparent to-amber-500/50" />
          </div>
        </div>

        {/* Navigation & Search Row */}
        <div className="flex items-center justify-between gap-3 overflow-x-auto pb-2 no-scrollbar">
          {/* Categories Horizontal Scroll */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setActiveCategory(cat)}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase whitespace-nowrap transition-all shrink-0 backdrop-blur-md ${
                  activeCategory.toLowerCase() === cat.toLowerCase()
                    ? "bg-amber-500 text-black shadow-[0_0_12px_rgba(245,158,11,0.4)]"
                    : "bg-[#0b0c12]/80 text-neutral-400 border border-neutral-800/80 hover:border-neutral-700"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Inline Right Search Control */}
          <div className="shrink-0 ml-auto">
            {isSearchOpen ? (
              <div className="flex items-center gap-1.5 bg-[#0b0c12]/90 border border-amber-500/50 rounded-xl px-2.5 py-1 backdrop-blur-md transition-all w-36 sm:w-48">
                <span className="text-amber-500 text-xs">🔍</span>
                <input
                  type="text"
                  placeholder="Search..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="bg-transparent text-xs text-white placeholder-neutral-500 outline-none w-full"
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
                className="bg-[#0b0c12]/80 hover:bg-[#0b0c12] border border-neutral-800 hover:border-amber-500/50 px-3 py-1.5 rounded-xl text-neutral-300 hover:text-amber-400 backdrop-blur-md transition-all flex items-center gap-1.5 text-[11px] font-bold uppercase whitespace-nowrap"
              >
                <span>🔍</span>
                <span className="hidden sm:inline">Search</span>
              </button>
            )}
          </div>
        </div>

        {/* Compact 2-Column Grid Layout */}
        <div className="mt-4">
          {loading ? (
            <div className="text-center py-12 text-amber-500/70 text-xs font-black uppercase tracking-widest animate-pulse">
              Loading Menu...
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="text-center py-12 bg-[#0b0c12]/80 backdrop-blur-xl border border-neutral-800 rounded-2xl text-neutral-500 text-xs font-bold uppercase tracking-widest">
              No items found
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
              {filteredItems.map((item) => (
                <div
                  key={item.id}
                  className="bg-[#0b0c12]/80 backdrop-blur-xl border border-neutral-800/80 p-2.5 rounded-2xl flex flex-col justify-between shadow-xl hover:border-amber-500/30 transition-all group"
                >
                  <div>
                    {item.image_url ? (
                      <img
                        src={item.image_url}
                        alt={item.title}
                        className="w-full h-24 sm:h-28 rounded-xl object-cover border border-neutral-800/80 mb-2 group-hover:scale-[1.02] transition-transform"
                      />
                    ) : (
                      <div className="w-full h-24 sm:h-28 rounded-xl bg-[#12141e] border border-neutral-800 flex items-center justify-center text-2xl mb-2">
                        🍽️
                      </div>
                    )}

                    <h3 className="font-bold text-xs sm:text-sm text-white truncate leading-tight">
                      {item.title}
                    </h3>
                    {item.description && (
                      <p className="text-neutral-400 text-[10px] line-clamp-1 mt-0.5">
                        {item.description}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-1 mt-2 pt-2 border-t border-neutral-800/60">
                    <p className="font-black text-amber-400 text-xs font-mono truncate">
                      ₦{(item.price || 0).toLocaleString()}
                    </p>
                    <button
                      onClick={() => addToCart(item)}
                      className="bg-amber-500 hover:bg-amber-400 text-black px-2.5 py-1 rounded-lg text-[10px] font-black uppercase transition-all shrink-0 shadow-[0_0_8px_rgba(245,158,11,0.2)]"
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

      {/* Floating Bottom Cart Bar */}
      {cart.length > 0 && (
        <div className="fixed bottom-4 left-3 right-3 max-w-xl mx-auto z-40 bg-[#0b0c12]/95 backdrop-blur-xl border border-amber-500/40 p-3 rounded-2xl shadow-2xl flex items-center justify-between gap-3">
          <div>
            <span className="text-[9px] font-black uppercase text-neutral-400 block">
              {cart.reduce((a, b) => a + b.quantity, 0)} Selected
            </span>
            <span className="font-black text-amber-400 text-sm font-mono">
              ₦{cart.reduce((acc, item) => acc + item.price * item.quantity, 0).toLocaleString()}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setCart([])}
              className="bg-neutral-800 text-neutral-400 px-2.5 py-1.5 rounded-xl text-[11px] font-black uppercase"
            >
              Clear
            </button>
            <button
              onClick={handlePlaceOrder}
              disabled={isSubmitting}
              className="bg-amber-500 hover:bg-amber-400 text-black px-4 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all shadow-[0_0_12px_rgba(245,158,11,0.3)]"
            >
              {isSubmitting ? "Sending..." : "Order →"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
