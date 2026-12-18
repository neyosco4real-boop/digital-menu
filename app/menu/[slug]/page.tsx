"use client";

import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || "",
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ""
);

const ORDER_COOLDOWN_MS = 5000;
const HERO_IMAGE_URL =
  process.env.NEXT_PUBLIC_HERO_IMAGE_URL || "/images/hero-lounge.jpg";

// Configurable Footer Details (override in Vercel Env Vars per client)
const VENUE_NAME =
  process.env.NEXT_PUBLIC_VENUE_NAME || "The Privé Hotel & Lounge";
const VENUE_TAGLINE =
  process.env.NEXT_PUBLIC_VENUE_TAGLINE ||
  "24-Hour Dining, Bar & Suite Service (8:00 AM – 8:00 AM Shift)";
const HEAD_OFFICE_ADDRESS =
  process.env.NEXT_PUBLIC_HEAD_OFFICE_ADDRESS ||
  "Victoria Island / Lagos Island, Lagos, Nigeria";
const MAP_URL =
  process.env.NEXT_PUBLIC_MAP_URL ||
  "https://maps.google.com/?q=Lagos+Island,+Lagos,+Nigeria";
const SUPPORT_PHONE_PRIMARY =
  process.env.NEXT_PUBLIC_SUPPORT_PHONE_PRIMARY || "+234 800 000 0000";
const SUPPORT_PHONE_SECONDARY =
  process.env.NEXT_PUBLIC_SUPPORT_PHONE_SECONDARY || "";
const WHATSAPP_NUMBER =
  process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || "2348000000000";
const WHATSAPP_MESSAGE =
  process.env.NEXT_PUBLIC_WHATSAPP_MESSAGE ||
  "Hello, I need assistance with my order.";
const INSTAGRAM_URL = process.env.NEXT_PUBLIC_INSTAGRAM_URL || "#";
const TIKTOK_URL = process.env.NEXT_PUBLIC_TIKTOK_URL || "#";
const X_URL = process.env.NEXT_PUBLIC_X_URL || "#";
const FACEBOOK_URL = process.env.NEXT_PUBLIC_FACEBOOK_URL || "#";
const DEVELOPED_BY = process.env.NEXT_PUBLIC_DEVELOPED_BY || "";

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

  const cleanPhoneHref = (phone: string) => `tel:${phone.replace(/[^+\d]/g, "")}`;
  const whatsappHref = `https://wa.me/${WHATSAPP_NUMBER.replace(/\D/g, "")}?text=${encodeURIComponent(
    `${WHATSAPP_MESSAGE} (Table / Suite #${tableNumber})`
  )}`;

  return (
    <div className="min-h-screen flex flex-col bg-[#020203] text-white font-sans selection:bg-amber-500/30 overflow-x-hidden">
      {/* Success Notification Banner */}
      {orderSuccess && (
        <div className="fixed top-4 left-4 right-4 max-w-md mx-auto z-50 bg-emerald-500 text-black font-black text-xs uppercase tracking-widest text-center py-3 px-6 rounded-2xl shadow-xl">
          ✨ Order Sent for Table / Suite #{tableNumber}!
        </div>
      )}

      {/* Full-Viewport Hero Banner With Hotel / Dining Background Photo */}
      <section className="relative w-full min-h-[100dvh] flex flex-col justify-between overflow-hidden border-b border-neutral-800/90 bg-[#0b0c12]">
        <img
          src={HERO_IMAGE_URL}
          alt="Hotel, Bar and Restaurant Dining"
          onError={(e) => {
            e.currentTarget.style.display = "none";
          }}
          className="absolute inset-0 w-full h-full object-cover object-center opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-black/75 via-black/55 to-[#020203]" />

        {/* Top Table & Venue Bar */}
        <div className="relative z-10 w-full max-w-4xl mx-auto px-4 pt-6 flex items-center justify-between gap-2">
          <span className="bg-[#0e0f17]/90 text-amber-400 border border-amber-500/35 px-3.5 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping" />
            Table / Suite #{tableNumber}
          </span>
          <span className="text-[9px] sm:text-[10px] font-black uppercase tracking-[0.2em] text-neutral-300/90">
            Hotel • Bar • Restaurant
          </span>
        </div>

        {/* Centered Headline & Search */}
        <div className="relative z-10 w-full max-w-4xl mx-auto px-4 py-10 text-center my-auto">
          <span className="inline-block bg-black/50 border border-amber-500/30 text-amber-300 text-[10px] font-black uppercase tracking-[0.28em] px-4 py-1.5 rounded-full mb-4">
            - THE PRIVÉ COLLECTION •
          </span>

          <h1 className="text-4xl sm:text-6xl font-black tracking-tight text-white uppercase leading-tight">
            Culinary{" "}
            <span className="block sm:inline text-transparent bg-clip-text bg-gradient-to-r from-amber-200 via-amber-400 to-amber-500">
              Excellence
            </span>
          </h1>

          <p className="text-xs sm:text-base text-neutral-200/90 max-w-xl mx-auto mt-3.5 leading-relaxed">
            Order directly to your table or suite across our restaurant, bar, and hotel menu.
          </p>

          {/* Centered Search Pill Inside Hero */}
          <div className="mt-8 max-w-md mx-auto">
            <div className="flex items-center gap-2 bg-[#090a0f]/90 border border-amber-500/40 focus-within:border-amber-400 rounded-full pl-4 pr-1.5 py-1.5 shadow-2xl">
              <span className="text-amber-400 text-xs">🔍</span>
              <input
                type="text"
                placeholder="Search dishes, drinks, or room service..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    document
                      .getElementById("menu-tabs")
                      ?.scrollIntoView({ behavior: "smooth" });
                  }
                }}
                className="bg-transparent text-xs sm:text-sm text-white placeholder-neutral-400 outline-none flex-1 px-1"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-bold px-3.5 py-2 rounded-full transition-colors"
                >
                  Clear
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    document
                      .getElementById("menu-tabs")
                      ?.scrollIntoView({ behavior: "smooth" })
                  }
                  className="bg-amber-500 hover:bg-amber-400 text-black text-[11px] font-black uppercase tracking-wider px-4 py-2 rounded-full transition-colors"
                >
                  Search
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Bottom Scroll Prompt */}
        <div className="relative z-10 pb-8 flex justify-center">
          <button
            type="button"
            onClick={() =>
              document
                .getElementById("menu-tabs")
                ?.scrollIntoView({ behavior: "smooth" })
            }
            aria-label="Scroll down to menu categories"
            className="flex flex-col items-center gap-2 text-neutral-300/80 hover:text-amber-400 transition-colors"
          >
            <div className="w-6 h-10 rounded-full border-2 border-neutral-400/70 flex justify-center pt-2">
              <span className="w-1 h-2 rounded-full bg-amber-400 animate-bounce" />
            </div>
            <span className="text-[9px] font-black uppercase tracking-[0.25em]">
              Scroll to Menu
            </span>
          </button>
        </div>
      </section>

      {/* Category Pill Strip Below Hero (All, Restaurant, Bar, Hotel) */}
      <div
        id="menu-tabs"
        className="sticky top-0 z-30 bg-[#020203]/95 backdrop-blur-md border-b border-neutral-800/80"
      >
        <div className="max-w-5xl mx-auto px-4 py-3 flex flex-wrap items-center gap-2">
          {categories.map((cat) => {
            const isActive = activeCategory.toLowerCase() === cat.toLowerCase();
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`px-4 py-2 rounded-full text-[11px] font-black uppercase tracking-wider whitespace-nowrap transition-all duration-200 border ${
                  isActive
                    ? "bg-amber-500 text-black border-amber-400 shadow-[0_0_15px_rgba(245,158,11,0.35)]"
                    : "bg-[#0b0c12] text-neutral-300 border-neutral-800 hover:border-amber-500/40 hover:text-white"
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* Menu Items Grid */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 pt-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm sm:text-base font-black uppercase tracking-wider text-white border-l-4 border-amber-500 pl-3">
            {activeCategory}
          </h2>
          <span className="text-[11px] font-bold text-neutral-400">
            {filteredItems.length} {filteredItems.length === 1 ? "item" : "items"}
          </span>
        </div>

        {loading ? (
          <div className="text-center py-20 text-amber-400/80 text-xs font-black uppercase tracking-[0.3em] animate-pulse">
            Curating Luxury Experience...
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="text-center py-16 bg-[#0a0b10] border border-neutral-800/80 rounded-3xl text-neutral-500 text-xs font-bold uppercase tracking-widest">
            No items available in this selection
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5">
            {filteredItems.map((item) => {
              const isSoldOut = item.is_available === false;

              return (
                <div
                  key={item.id}
                  className={`bg-[#090a0f] border p-3 rounded-3xl flex flex-col justify-between shadow-xl transition-all duration-300 overflow-hidden ${
                    isSoldOut
                      ? "border-rose-500/25 opacity-75"
                      : "border-neutral-800 hover:border-amber-500/40"
                  }`}
                >
                  <div>
                    <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl mb-2.5 border border-neutral-800/80 bg-[#10121a]">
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
                        <span className="absolute top-2 left-2 bg-rose-950/95 text-rose-400 border border-rose-500/50 px-2.5 py-0.5 rounded-lg text-[9px] font-black uppercase tracking-wider shadow-lg">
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

                  <div className="flex items-center justify-between gap-1 mt-3 pt-2.5 border-t border-neutral-800/60">
                    <p
                      className={`font-black text-xs sm:text-sm font-mono tracking-tight truncate ${
                        isSoldOut ? "text-neutral-500 line-through" : "text-amber-400"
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
                          ? "bg-neutral-900 text-neutral-500 border border-neutral-800 cursor-not-allowed"
                          : "bg-amber-500 hover:bg-amber-400 text-black active:scale-95"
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
      </main>

      {/* Dark High-Contrast Footer */}
      <footer className="mt-auto pt-16 border-t border-neutral-800/90 bg-[#07080d] text-neutral-300">
        <div className="max-w-5xl mx-auto px-4 py-12 grid grid-cols-1 md:grid-cols-2 gap-10">
          {/* Left Column: Venue Identity, Address & Support */}
          <div className="space-y-6">
            <div className="inline-block bg-[#0e0f17] border border-amber-500/30 rounded-2xl px-4 py-3">
              <p className="text-[10px] font-black uppercase tracking-[0.28em] text-amber-400">
                THE PRIVÉ COLLECTION
              </p>
              <p className="text-sm font-black uppercase tracking-wider text-white mt-0.5">
                {VENUE_NAME}
              </p>
              <p className="text-[11px] text-neutral-400 mt-1">
                {VENUE_TAGLINE}
              </p>
            </div>

            <div>
              <h3 className="text-[11px] font-black uppercase tracking-[0.2em] text-amber-400/90">
                Our Head Office Address
              </h3>
              <p className="text-sm text-neutral-200 mt-1.5">
                {HEAD_OFFICE_ADDRESS}
              </p>
              <a
                href={MAP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-400 hover:text-amber-300 mt-2 transition-colors"
              >
                <span>View Map</span>
                <span aria-hidden="true">→</span>
              </a>
            </div>

            <div>
              <h3 className="text-[11px] font-black uppercase tracking-[0.2em] text-amber-400/90">
                Our Customer Care Line
              </h3>
              <div className="flex flex-col gap-1.5 mt-1.5 font-mono text-sm font-bold text-amber-300">
                <a
                  href={cleanPhoneHref(SUPPORT_PHONE_PRIMARY)}
                  className="hover:text-amber-200 transition-colors w-fit"
                >
                  {SUPPORT_PHONE_PRIMARY}
                </a>
                {SUPPORT_PHONE_SECONDARY && (
                  <a
                    href={cleanPhoneHref(SUPPORT_PHONE_SECONDARY)}
                    className="hover:text-amber-200 transition-colors w-fit"
                  >
                    {SUPPORT_PHONE_SECONDARY}
                  </a>
                )}
              </div>
            </div>
          </div>

          {/* Right Column: Concierge / WhatsApp & Social Links */}
          <div className="flex flex-col justify-between space-y-6">
            <div>
              <h3 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                Get in Touch
              </h3>
              <p className="text-xs sm:text-sm text-neutral-400 mt-2 leading-relaxed max-w-md">
                Have questions about our menu, dietary options, or suite service? Reach out to our hospitality team directly on WhatsApp.
              </p>

              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-5 inline-flex items-center justify-center gap-2.5 bg-amber-500 hover:bg-amber-400 text-black font-black text-xs sm:text-sm uppercase tracking-wider px-6 py-3.5 rounded-2xl shadow-[0_0_20px_rgba(245,158,11,0.28)] transition-all active:scale-95"
              >
                <span>💬</span>
                <span>Chat on WhatsApp</span>
              </a>
            </div>

            {/* Social Links */}
            <div className="flex items-center gap-3 pt-2">
              <a
                href={INSTAGRAM_URL}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Instagram"
                className="w-10 h-10 rounded-full bg-[#0e0f17] border border-neutral-800 hover:border-amber-500/50 text-neutral-300 hover:text-amber-400 flex items-center justify-center text-xs font-black transition-colors"
              >
                IG
              </a>
              <a
                href={TIKTOK_URL}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="TikTok"
                className="w-10 h-10 rounded-full bg-[#0e0f17] border border-neutral-800 hover:border-amber-500/50 text-neutral-300 hover:text-amber-400 flex items-center justify-center text-xs font-black transition-colors"
              >
                TT
              </a>
              <a
                href={X_URL}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="X"
                className="w-10 h-10 rounded-full bg-[#0e0f17] border border-neutral-800 hover:border-amber-500/50 text-neutral-300 hover:text-amber-400 flex items-center justify-center text-xs font-black transition-colors"
              >
                𝕏
              </a>
              <a
                href={FACEBOOK_URL}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Facebook"
                className="w-10 h-10 rounded-full bg-[#0e0f17] border border-neutral-800 hover:border-amber-500/50 text-neutral-300 hover:text-amber-400 flex items-center justify-center text-xs font-black transition-colors"
              >
                f
              </a>
            </div>
          </div>
        </div>

        {/* Bottom Legal & Attribution Strip */}
        <div
          className={`border-t border-neutral-800/80 bg-[#040407] ${
            cart.length > 0 ? "pb-24" : ""
          }`}
        >
          <div className="max-w-5xl mx-auto px-4 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-neutral-400">
            <p>
              Copyright © 2026{" "}
              <span className="text-amber-400 font-semibold">{VENUE_NAME}</span>. All Rights Reserved.
            </p>
            {DEVELOPED_BY && (
              <p>
                Developed by{" "}
                <span className="text-amber-400 font-semibold">{DEVELOPED_BY}</span>
              </p>
            )}
          </div>
        </div>
      </footer>

      {/* Floating Order Bar */}
      {cart.length > 0 && (
        <div className="fixed bottom-6 left-4 right-4 max-w-lg mx-auto z-40 bg-[#090a0f] border border-amber-500/50 p-3.5 rounded-3xl shadow-2xl flex items-center justify-between gap-4">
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
              className="bg-neutral-900 text-neutral-400 px-3 py-2 rounded-2xl text-[10px] font-black uppercase tracking-wider border border-neutral-800"
            >
              Clear
            </button>
            <button
              onClick={handleOrderButtonClick}
              disabled={isSubmitting || cooldownRemaining > 0}
              className="bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-black px-5 py-2 rounded-2xl text-[11px] font-black uppercase tracking-widest transition-all duration-200 shadow-[0_0_15px_rgba(245,158,11,0.3)] active:scale-95"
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