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

  const categories = ["All", ...Array.from(new Set(menuItems.map((item) => item.category)))];

  const filteredItems =
    activeCategory === "All"
      ? menuItems
      : menuItems.filter((item) => item.category === activeCategory);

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
    <div className="min-h-screen bg-[#030406] text-white font-sans selection:bg-amber-500/30 pb-28">
      {/* Top Header Bar */}
      <div className="sticky top-0 z-50 bg-[#0b0c12]/95 backdrop-blur-xl border-b border-neutral-800 px-4 py-3 flex items-center justify-between">
        <span className="text-sm font-black uppercase text-amber-400 tracking-widest">
          DIGITAL MENU
        </span>
        <span className="bg-amber-500/10 text-amber-400 border border-amber-500/30 px-3 py-1 rounded-xl text-xs font-black uppercase">
          Table #{tableNumber}
        </span>
      </div>

      {orderSuccess && (
        <div className="bg-emerald-500 text-black font-black text-xs uppercase tracking-widest text-center py-2.5 px-4 animate-bounce">
          🎉 Your order has been placed successfully!
        </div>
      )}

      <div className="max-w-2xl mx-auto px-4 mt-6">
        {/* Categories */}
        <div className="flex items-center gap-2 overflow-x-auto pb-3 no-scrollbar">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setActiveCategory(cat)}
              className={`px-4 py-2 rounded-xl text-xs font-black uppercase whitespace-nowrap transition-all ${
                activeCategory === cat
                  ? "bg-amber-500 text-black shadow-[0_0_12px_rgba(245,158,11,0.3)]"
                  : "bg-[#0b0c12] text-neutral-400 border border-neutral-800"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Menu Items List */}
        <div className="mt-6 space-y-4">
          {loading ? (
            <div className="text-center py-12 text-amber-500/70 text-xs font-black uppercase tracking-widest animate-pulse">
              Loading Menu...
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="text-center py-12 bg-[#0b0c12] border border-neutral-800 rounded-2xl text-neutral-500 text-xs font-bold uppercase tracking-widest">
              No items found in this category
            </div>
          ) : (
            filteredItems.map((item) => (
              <div
                key={item.id}
                className="bg-[#0b0c12] border border-neutral-800 p-3.5 rounded-2xl flex items-center gap-4 shadow-xl"
              >
                {item.image_url ? (
                  <img
                    src={item.image_url}
                    alt={item.title}
                    className="w-20 h-20 rounded-xl object-cover border border-neutral-800 shrink-0"
                  />
                ) : (
                  <div className="w-20 h-20 rounded-xl bg-[#12141e] border border-neutral-800 flex items-center justify-center text-2xl shrink-0">
                    🍽️
                  </div>
                )}

                <div className="flex-1 min-w-0">
                  <h3 className="font-bold text-sm text-white truncate">{item.title}</h3>
                  {item.description && (
                    <p className="text-neutral-400 text-xs truncate mt-0.5">
                      {item.description}
                    </p>
                  )}
                  <p className="font-black text-amber-400 text-sm font-mono mt-1">
                    ₦{(item.price || 0).toLocaleString()}
                  </p>
                </div>

                <button
                  onClick={() => addToCart(item)}
                  className="bg-amber-500 hover:bg-amber-400 text-black px-3.5 py-2 rounded-xl text-xs font-black uppercase shrink-0 transition-all"
                >
                  + Add
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Floating Bottom Cart Bar */}
      {cart.length > 0 && (
        <div className="fixed bottom-4 left-4 right-4 max-w-2xl mx-auto z-40 bg-[#0b0c12]/95 backdrop-blur-xl border border-amber-500/40 p-3.5 rounded-2xl shadow-2xl flex items-center justify-between gap-4">
          <div>
            <span className="text-[10px] font-black uppercase text-neutral-400 block">
              {cart.reduce((a, b) => a + b.quantity, 0)} Items Selected
            </span>
            <span className="font-black text-amber-400 text-base font-mono">
              ₦{cart.reduce((acc, item) => acc + item.price * item.quantity, 0).toLocaleString()}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setCart([])}
              className="bg-neutral-800 text-neutral-400 px-3 py-2 rounded-xl text-xs font-black uppercase"
            >
              Clear
            </button>
            <button
              onClick={handlePlaceOrder}
              disabled={isSubmitting}
              className="bg-amber-500 hover:bg-amber-400 text-black px-5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all"
            >
              {isSubmitting ? "Sending..." : "Place Order →"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
