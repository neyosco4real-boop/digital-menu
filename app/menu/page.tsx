"use client";

import { useState, useEffect, use } from "react";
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

export default function CustomerMenuPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const resolvedParams = use(params);
  const tableNumber = resolvedParams?.slug || "1";

  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [categories, setCategories] = useState<string[]>(["All"]);
  const [activeCategory, setActiveCategory] = useState<string>("All");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [orderStatus, setOrderStatus] = useState<"idle" | "submitting" | "success" | "error">("idle");

  useEffect(() => {
    async function fetchMenu() {
      const { data, error } = await supabase
        .from("menu_items")
        .select("*")
        .order("created_at", { ascending: false });

      if (!error && data) {
        setMenuItems(data as MenuItem[]);
        const uniqueCats = Array.from(new Set(data.map((item: MenuItem) => item.category || "General")));
        setCategories(["All", ...uniqueCats]);
      }
      setLoading(false);
    }
    fetchMenu();
  }, []);

  const filteredItems = menuItems.filter((item) => {
    const matchesCategory = activeCategory === "All" || item.category === activeCategory;
    const matchesSearch =
      item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (item.description && item.description.toLowerCase().includes(searchQuery.toLowerCase()));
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

  const updateQuantity = (id: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.id === id) {
            const newQty = item.quantity + delta;
            return newQty > 0 ? { ...item, quantity: newQty } : null;
          }
          return item;
        })
        .filter(Boolean) as CartItem[]
    );
  };

  const cartTotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);

  const handlePlaceOrder = async () => {
    if (cart.length === 0) return;
    setOrderStatus("submitting");

    const payload = {
      table_number: tableNumber,
      items: cart.map((i) => ({ id: i.id, title: i.title, price: i.price, quantity: i.quantity })),
      total_price: cartTotal,
      status: "Pending",
    };

    const { error } = await supabase.from("orders").insert([payload]);

    if (!error) {
      setOrderStatus("success");
      setCart([]);
      setTimeout(() => {
        setOrderStatus("idle");
        setIsCartOpen(false);
      }, 3000);
    } else {
      setOrderStatus("error");
    }
  };

  return (
    <div className="min-h-screen bg-[#030406] text-white font-sans pb-28">
      {/* Top Header */}
      <header className="sticky top-0 z-30 bg-[#0b0c12]/95 backdrop-blur-md border-b border-neutral-800 px-4 py-3 shadow-xl">
        <div className="max-w-md mx-auto flex items-center justify-between gap-3">
          <div>
            <h1 className="text-base font-black tracking-tight uppercase text-amber-500">DIGITAL MENU</h1>
            <p className="text-[10px] text-neutral-400 font-bold uppercase tracking-wider">
              Table <span className="text-amber-400 font-extrabold">#{tableNumber}</span>
            </p>
          </div>

          <button
            onClick={() => setIsCartOpen(true)}
            className="relative bg-amber-500 hover:bg-amber-400 text-black px-3.5 py-2 rounded-xl font-black text-xs uppercase tracking-wider shadow-lg flex items-center gap-1.5 transition-all"
          >
            <span>🛒 Cart</span>
            {cart.length > 0 && (
              <span className="bg-black text-amber-400 text-[10px] font-mono px-1.5 py-0.5 rounded-full">
                {cart.reduce((a, b) => a + b.quantity, 0)}
              </span>
            )}
          </button>
        </div>

        {/* Search Bar */}
        <div className="max-w-md mx-auto mt-3 relative">
          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400 text-xs">🔍</span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search food or drinks..."
            className="w-full bg-[#12141e] border border-neutral-800 rounded-xl py-2 pl-9 pr-8 text-xs text-white placeholder-neutral-500 outline-none focus:border-amber-500 transition-all"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-white text-xs"
            >
              ✕
            </button>
          )}
        </div>
      </header>

      {/* Category Tabs */}
      <div className="max-w-md mx-auto px-4 mt-3">
        <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setActiveCategory(cat)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-black uppercase whitespace-nowrap transition-all ${
                activeCategory === cat
                  ? "bg-amber-500 text-black shadow-md"
                  : "bg-[#0b0c12] text-neutral-400 border border-neutral-800 hover:border-neutral-700"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Menu List */}
      <main className="max-w-md mx-auto px-4 mt-4 space-y-4">
        {loading ? (
          <div className="text-center py-12 text-amber-500/70 text-xs font-black uppercase tracking-widest animate-pulse">
            Loading Menu...
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="text-center py-12 bg-[#0b0c12] border border-neutral-800 rounded-2xl text-neutral-500 text-xs font-bold uppercase tracking-widest">
            {searchQuery ? `No items matching "${searchQuery}"` : "No items available in this category"}
          </div>
        ) : (
          filteredItems.map((item) => (
            <div
              key={item.id}
              className="bg-[#0b0c12] border border-neutral-800/80 hover:border-amber-500/30 p-3.5 rounded-2xl flex gap-3.5 items-center shadow-lg transition-all"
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
                  <p className="text-[11px] text-neutral-400 line-clamp-2 mt-0.5">{item.description}</p>
                )}
                <div className="flex items-center justify-between mt-2">
                  <span className="font-black text-amber-400 text-sm font-mono">
                    ₦{item.price.toLocaleString()}
                  </span>
                  <button
                    onClick={() => addToCart(item)}
                    className="bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border border-amber-500/30 px-3 py-1 rounded-lg text-xs font-black uppercase transition-all"
                  >
                    + Add
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </main>

      {/* Slide-over Cart Drawer */}
      {isCartOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex justify-end">
          <div className="w-full max-w-md bg-[#0b0c12] border-l border-neutral-800 p-5 flex flex-col justify-between h-full shadow-2xl">
            <div>
              <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
                <h2 className="text-sm font-black text-amber-400 uppercase tracking-wide">
                  Your Order (Table #{tableNumber})
                </h2>
                <button onClick={() => setIsCartOpen(false)} className="text-neutral-400 hover:text-white text-base">
                  ✕
                </button>
              </div>

              {cart.length === 0 ? (
                <p className="text-center py-12 text-neutral-500 text-xs uppercase tracking-widest font-bold">
                  Your cart is empty
                </p>
              ) : (
                <div className="mt-4 space-y-3 max-h-[60vh] overflow-y-auto pr-1">
                  {cart.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between bg-[#12141e] border border-neutral-800 p-3 rounded-xl text-xs"
                    >
                      <div className="flex-1 truncate pr-2">
                        <p className="font-bold text-white truncate">{item.title}</p>
                        <p className="text-amber-400 font-mono text-[11px]">
                          ₦{(item.price * item.quantity).toLocaleString()}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 bg-[#0b0c12] border border-neutral-800 rounded-lg px-2 py-1">
                        <button onClick={() => updateQuantity(item.id, -1)} className="text-amber-400 font-bold px-1">
                          -
                        </button>
                        <span className="font-mono text-xs font-bold text-white">{item.quantity}</span>
                        <button onClick={() => updateQuantity(item.id, 1)} className="text-amber-400 font-bold px-1">
                          +
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {cart.length > 0 && (
              <div className="border-t border-neutral-800 pt-4 space-y-3">
                <div className="flex justify-between items-center text-sm font-black">
                  <span className="text-neutral-400 uppercase">Total</span>
                  <span className="text-amber-400 font-mono text-base">₦{cartTotal.toLocaleString()}</span>
                </div>

                {orderStatus === "success" ? (
                  <div className="bg-emerald-500/10 border border-emerald-500 text-emerald-400 text-center py-3 rounded-xl text-xs font-black uppercase">
                    ✅ Order Placed Successfully!
                  </div>
                ) : orderStatus === "error" ? (
                  <div className="bg-rose-500/10 border border-rose-500 text-rose-400 text-center py-3 rounded-xl text-xs font-black uppercase">
                    ❌ Failed to place order. Try again.
                  </div>
                ) : (
                  <button
                    onClick={handlePlaceOrder}
                    disabled={orderStatus === "submitting"}
                    className="w-full bg-amber-500 hover:bg-amber-400 text-black font-black uppercase text-xs py-3.5 rounded-xl tracking-widest shadow-lg transition-all"
                  >
                    {orderStatus === "submitting" ? "Sending Order..." : "Confirm & Send Order"}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
