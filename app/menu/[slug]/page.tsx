"use client";

import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || "",
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ""
);

const ORDER_COOLDOWN_MS = 5000;

interface MenuItem {
  id: string;
  title: string;
  price: number;
  category: string;
  image_url?: string | null;
  description?: string | null;
  is_available?: boolean;
}

interface CartItem extends MenuItem {
  quantity: number;
}

function getOrCreateSessionId(): string {
  if (typeof window === "undefined") return "server";
  const key = "vip_menu_session_id";
  let existing = localStorage.getItem(key);
  if (!existing) {
    existing = `sess_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 8)}`;
    localStorage.setItem(key, existing);
  }
  return existing;
}

export default function CustomerMenuPage() {
  const params = useParams();
  const rawSlug = params?.slug;
  const tableNumber =
    (Array.isArray(rawSlug) ? rawSlug[0] : rawSlug)?.trim() || "1";

  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [activeCategory, setActiveCategory] = useState<string>("All");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(false);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [cooldownRemaining, setCooldownRemaining] = useState<number>(0);
  const [orderSuccess, setOrderSuccess] = useState<boolean>(false);
  const [sessionId, setSessionId] = useState<string>("");

  useEffect(() => {
    setSessionId(getOrCreateSessionId());

    async function fetchMenu() {
      const { data, error } = await supabase.from("menu_items").select("*");
      if (!error && data) {
        setMenuItems(data as MenuItem[]);
      }
      setLoading(false);
    }
    fetchMenu();
  }, []);

  useEffect(() => {
    if (cooldownRemaining <= 0) return;
    const timer = setInterval(() => {
      setCooldownRemaining((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownRemaining]);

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

  const cartTotal = cart.reduce((acc, item) => acc + item.price * item.quantity, 0);

  const addToCart = (item: MenuItem) => {
    if (item.is_available === false) return;

    setCart((prev) => {
      const existing = prev.find((i) => i.id === item.id);
      if (existing) {
        return prev.map((i) => (i.id === item.id ? { ...i, quantity: i.quantity + 1 } : i));
      }
      return [...prev, { ...item, quantity: 1 }];
    });
  };

  const handleOrderButtonClick = async () => {
    if (cart.length === 0 || isSubmitting || cooldownRemaining > 0) return;
    setIsSubmitting(true);

    const orderPayload = {
      table_number: tableNumber,
      items: cart,
      total_price: cartTotal,
      status: "Pending",
      payment_status: "Unpaid",
      customer_name: null,
      customer_phone: null,
      guest_photo_url: null,
      handled_by: null,
      device_session_id: sessionId || getOrCreateSessionId(),
    };

    const { error } = await supabase.from("orders").insert([orderPayload]);

    setIsSubmitting(false);

    if (!error) {
      setOrderSuccess(true);
      setCart([]);
      setCooldownRemaining(Math.ceil(ORDER_COOLDOWN_MS / 1000));
      setTimeout(() => setOrderSuccess(false), 5000);
    } else {
      alert("Failed to send order. Please try again.");
    }
  };

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_15%_10%,rgba(245,158,11,0.16),transparent_38%),radial-gradient(circle_at_85%_20%,rgba(16,185,129,0.08),transparent_42%),linear-gradient(180deg,#08090e_0%,#020203_100%)] text-white font-sans selection:bg-amber-500/30 pb-32 relative overflow-x-hidden tabular-nums">
      {/* Background Ambient Glows */}
      <div className="fixed inset-0 pointer-events-none z-0">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[520px] h-[300px] bg-amber-500/12 rounded-full blur-[140px]" />
      </div>

      {/* Success Notification Banner */}
      {orderSuccess && (
        <div className="fixed top-4 left-4 right-4 max-w-md mx-auto z-50 bg-emerald-400/95 backdrop-blur-xl text-black font-black text-xs uppercase tracking-widest text-center py-3 px-6 rounded-2xl shadow-[0_12px_32px_rgba(16,185,129,0.35)] border border-white/25">
          ✨ Order Sent for Table / Suite #{tableNumber}!
        </div>
      )}

      <div className="relative z-10 max-w-5xl mx-auto px-3.5 sm:px-4 pt-6">
        {/* Top Table / VIP Suite Badge */}
        <div className="flex items-center justify-between mb-6">
          <span className="bg-white/[0.04] backdrop-blur-xl text-amber-300 border border-amber-400/30 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] px-3.5 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping" />
            Table / Suite #{tableNumber}
          </span>
          <span className="text-[9px] font-black uppercase tracking-[0.2em] text-neutral-400">
            Exclusive Dining
          </span>
        </div>

        {/* Clean Luxury Header */}
        <div className="text-center mb-8">
          <span className="text-[10px] font-black uppercase tracking-[0.4em] text-amber-400/90 block mb-1">
            - THE PRIVÉ COLLECTION •
          </span>
          <h1 className="text-3xl sm:text-4xl font-black tracking-[0.15em] text-transparent bg-clip-text bg-gradient-to-r from-amber-100 via-amber-300 to-amber-500 uppercase">
            LUXURY MENU
          </h1>
        </div>

        {/* Glassmorphic Category & Search Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setActiveCategory(cat)}
                className={`px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-2xl text-[10px] sm:text-[11px] font-black uppercase tracking-wider whitespace-nowrap transition-all duration-200 shrink-0 border backdrop-blur-xl ${
                  activeCategory.toLowerCase() === cat.toLowerCase()
                    ? "bg-amber-500/95 text-black border-amber-300/60 shadow-[0_0_18px_rgba(245,158,11,0.38)]"
                    : "bg-white/[0.04] text-neutral-300 border-white/10 hover:bg-white/[0.08] hover:border-white/20 hover:text-white"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="shrink-0 ml-auto">
            {isSearchOpen ? (
              <div className="flex items-center gap-2 bg-white/[0.05] backdrop-blur-xl border border-amber-400/45 rounded-2xl px-3 py-1.5 w-36 sm:w-56 shadow-lg">
                <span className="text-amber-400 text-xs">🔍</span>
                <input
                  type="text"
                  placeholder="Search item..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="bg-transparent text-xs text-white placeholder-neutral-400 outline-none w-full font-medium"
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
                className="bg-white/[0.04] hover:bg-white/[0.08] backdrop-blur-xl border border-white/10 hover:border-amber-400/40 px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-2xl text-neutral-300 hover:text-amber-300 transition-all flex items-center gap-1.5 text-[10px] sm:text-[11px] font-black uppercase tracking-wider"
              >
                <span>🔍</span>
                <span className="hidden sm:inline">Search</span>
              </button>
            )}
          </div>
        </div>

        {/* 2-Column Glassmorphic Luxury Grid */}
        <div className="mt-4">
          {loading ? (
            <div className="text-center py-20 bg-white/[0.03] backdrop-blur-2xl border border-white/10 rounded-3xl text-amber-300/90 text-xs font-black uppercase tracking-[0.3em] animate-pulse">
              Curating Luxury Experience...
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="text-center py-16 bg-white/[0.03] backdrop-blur-2xl border border-white/10 rounded-3xl text-neutral-400 text-xs font-bold uppercase tracking-widest">
              No items available in this selection
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5">
              {filteredItems.map((item) => {
                const isSoldOut = item.is_available === false;

                return (
                  <div
                    key={item.id}
                    className={`bg-white/[0.04] backdrop-blur-2xl border p-3 rounded-3xl flex flex-col justify-between shadow-[0_16px_38px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.07)] transition-all duration-300 overflow-hidden ${
                      isSoldOut
                        ? "border-rose-400/25 opacity-75"
                        : "border-white/10 hover:bg-white/[0.06] hover:border-amber-400/35"
                    }`}
                  >
                    <div>
                      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl mb-2.5 border border-white/10 bg-black/35">
                        {item.image_url ? (
                          <img
                            src={item.image_url}
                            alt={item.title}
                            className={`w-full h-full object-cover transition-all ${
                              isSoldOut ? "grayscale brightness-75" : ""
                            }`}
                          />
                        ) : (
                          <div
                            className={`w-full h-full flex items-center justify-center text-3xl ${
                              isSoldOut ? "grayscale opacity-60" : ""
                            }`}
                          >
                            🥂
                          </div>
                        )}

                        {isSoldOut && (
                          <span className="absolute top-2 left-2 bg-rose-950/90 text-rose-300 border border-rose-400/40 px-2.5 py-0.5 rounded-lg text-[9px] font-black uppercase tracking-wider shadow-lg backdrop-blur-md">
                            Sold Out
                          </span>
                        )}
                      </div>

                      <h3 className="font-bold text-xs sm:text-sm text-white line-clamp-1 leading-tight tracking-wide">
                        {item.title}
                      </h3>
                      {item.description && (
                        <p className="text-neutral-400 text-[10px] line-clamp-1 mt-1 leading-relaxed font-normal">
                          {item.description}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-1 mt-3 pt-2.5 border-t border-white/10">
                      <p
                        className={`font-black text-xs sm:text-sm font-mono tracking-tight truncate ${
                          isSoldOut ? "text-neutral-500 line-through" : "text-amber-300"
                        }`}
                      >
                        ₦{(item.price || 0).toLocaleString()}
                      </p>
                      <button
                        type="button"
                        disabled={isSoldOut}
                        onClick={() => addToCart(item)}
                        className={`px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all duration-200 shrink-0 ${
                          isSoldOut
                            ? "bg-white/[0.03] text-neutral-500 border border-white/10 cursor-not-allowed"
                            : "bg-amber-500/95 hover:bg-amber-400 text-black shadow-[0_4px_14px_rgba(245,158,11,0.25)] active:scale-95"
                        }`}
                      >
                        {isSoldOut ? "Sold Out" : "+ Add"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Glassmorphic Floating Order Bar */}
      {cart.length > 0 && (
        <div className="fixed bottom-6 left-4 right-4 max-w-lg mx-auto z-40 bg-[#0b0c12]/80 backdrop-blur-2xl border border-amber-400/40 shadow-[0_20px_50px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.1)] p-3.5 rounded-3xl flex items-center justify-between gap-4">
          <div className="pl-1">
            <span className="text-[9px] font-black uppercase tracking-widest text-neutral-400 block">
              {cart.reduce((a, b) => a + b.quantity, 0)} Selected
            </span>
            <span className="font-black text-amber-300 text-base font-mono">
              ₦{cartTotal.toLocaleString()}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setCart([])}
              className="bg-white/[0.04] hover:bg-white/[0.08] text-neutral-300 px-3 py-2 rounded-2xl text-[10px] font-black uppercase tracking-wider border border-white/10 transition-all"
            >
              Clear
            </button>
            <button
              onClick={handleOrderButtonClick}
              disabled={isSubmitting || cooldownRemaining > 0}
              className="bg-amber-500/95 hover:bg-amber-400 disabled:opacity-60 text-black px-5 py-2 rounded-2xl text-[11px] font-black uppercase tracking-widest transition-all duration-200 shadow-[0_0_20px_rgba(245,158,11,0.35)] active:scale-95"
            >
              {isSubmitting
                ? "Sending..."
                : cooldownRemaining > 0
                ? `Wait ${cooldownRemaining}s`
                : "Order Now →"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}