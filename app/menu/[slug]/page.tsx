"use client";

import { useState, useEffect, useRef } from "react";
import { useParams } from "next/navigation";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || "",
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ""
);

const STORAGE_BUCKET = "menu-images";
const HIGH_VALUE_THRESHOLD = 15000;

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
  const [orderSuccess, setOrderSuccess] = useState<boolean>(false);

  // High-value guest accountability modal state
  const [isGuestModalOpen, setIsGuestModalOpen] = useState<boolean>(false);
  const [customerName, setCustomerName] = useState<string>("");
  const [customerPhone, setCustomerPhone] = useState<string>("");
  const [modalError, setModalError] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string>("");

  // Camera capture state
  const [isCameraActive, setIsCameraActive] = useState<boolean>(false);
  const [capturedPhotoDataUrl, setCapturedPhotoDataUrl] = useState<string | null>(null);
  const [capturedPhotoBlob, setCapturedPhotoBlob] = useState<Blob | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopCameraStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setIsCameraActive(false);
  };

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

    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  useEffect(() => {
    stopCameraStream();
    setIsGuestModalOpen(false);
    setModalError(null);
  }, [tableNumber]);

  const startCamera = async () => {
    setModalError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setModalError("Camera access is not supported on this browser/device.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      setIsCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 50);
    } catch {
      setModalError("Camera permission was denied or unavailable. Please allow camera access to continue.");
    }
  };

  const capturePhoto = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    const width = video.videoWidth || 480;
    const height = video.videoHeight || 360;
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, width, height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.75);
    setCapturedPhotoDataUrl(dataUrl);

    canvas.toBlob(
      (blob) => {
        if (blob) setCapturedPhotoBlob(blob);
      },
      "image/jpeg",
      0.75
    );

    stopCameraStream();
  };

  const retakePhoto = () => {
    setCapturedPhotoDataUrl(null);
    setCapturedPhotoBlob(null);
    startCamera();
  };

  const closeGuestModal = () => {
    stopCameraStream();
    setIsGuestModalOpen(false);
    setModalError(null);
  };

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
  const requiresGuestDetails = cartTotal >= HIGH_VALUE_THRESHOLD;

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

  const uploadGuestPhoto = async (blob: Blob, activeSession: string): Promise<string | null> => {
    const filePath = `verifications/${Date.now()}-${activeSession}.jpg`;
    const { error } = await supabase.storage
      .from(STORAGE_BUCKET)
      .upload(filePath, blob, { contentType: "image/jpeg", upsert: true });

    if (error) {
      throw new Error(error.message);
    }

    const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(filePath);
    return data.publicUrl;
  };

  const submitOrderToSupabase = async (
    nameValue: string,
    phoneValue: string,
    photoUrlValue: string | null
  ) => {
    setIsSubmitting(true);

    const orderPayload = {
      table_number: tableNumber,
      items: cart,
      total_price: cartTotal,
      status: "Pending",
      payment_status: "Unpaid",
      customer_name: nameValue || null,
      customer_phone: phoneValue || null,
      guest_photo_url: photoUrlValue,
      device_session_id: sessionId || getOrCreateSessionId(),
    };

    const { error } = await supabase.from("orders").insert([orderPayload]);

    setIsSubmitting(false);

    if (!error) {
      stopCameraStream();
      setOrderSuccess(true);
      setCart([]);
      setCustomerName("");
      setCustomerPhone("");
      setCapturedPhotoDataUrl(null);
      setCapturedPhotoBlob(null);
      setModalError(null);
      setIsGuestModalOpen(false);
      setTimeout(() => setOrderSuccess(false), 5000);
    } else {
      alert("Failed to send order. Please try again.");
    }
  };

  const handleOrderButtonClick = () => {
    if (cart.length === 0) return;

    if (requiresGuestDetails) {
      setModalError(null);
      setIsGuestModalOpen(true);
      if (!capturedPhotoDataUrl) {
        startCamera();
      }
    } else {
      submitOrderToSupabase(customerName.trim(), customerPhone.trim(), null);
    }
  };

  const handleModalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = customerName.trim();
    const trimmedPhone = customerPhone.trim();

    if (!trimmedName || trimmedPhone.length < 7) {
      setModalError("Please enter both your full name and a valid phone/WhatsApp number.");
      return;
    }

    if (!capturedPhotoBlob) {
      setModalError("Please capture a guest photo before confirming this high-value order.");
      return;
    }

    setModalError(null);
    setIsSubmitting(true);

    try {
      const activeSession = sessionId || getOrCreateSessionId();
      const photoUrl = await uploadGuestPhoto(capturedPhotoBlob, activeSession);
      await submitOrderToSupabase(trimmedName, trimmedPhone, photoUrl);
    } catch {
      setIsSubmitting(false);
      setModalError("Could not upload verification photo. Please try again.");
    }
  };

  return (
    <div className="min-h-screen bg-[#020203] text-white font-sans selection:bg-amber-500/30 pb-32 relative overflow-hidden">
      {/* Background Ambient Glows - Positioned to Avoid Overflow */}
      <div className="fixed inset-0 pointer-events-none z-0">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[500px] h-[300px] bg-amber-500/10 rounded-full blur-[140px]" />
      </div>

      {/* Success Notification Banner */}
      {orderSuccess && (
        <div className="fixed top-4 left-4 right-4 max-w-md mx-auto z-50 bg-emerald-500 text-black font-black text-xs uppercase tracking-widest text-center py-3 px-6 rounded-2xl shadow-xl">
          ✨ Order Sent for Table / Suite #{tableNumber}!
        </div>
      )}

      <div className="relative z-10 max-w-5xl mx-auto px-4 pt-6">
        {/* Top Table / VIP Suite Badge */}
        <div className="flex items-center justify-between mb-6">
          <span className="bg-[#0e0f17] text-amber-400 border border-amber-500/30 px-3.5 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping" />
            Table / Suite #{tableNumber}
          </span>
          <span className="text-[9px] font-black uppercase tracking-[0.2em] text-neutral-500">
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

        {/* Category Navigation Bar */}
        <div className="flex items-center justify-between gap-3 overflow-x-auto pb-3 pr-4 no-scrollbar">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setActiveCategory(cat)}
                className={`px-4 py-2 rounded-2xl text-[11px] font-black uppercase tracking-wider whitespace-nowrap transition-all duration-200 shrink-0 border ${
                  activeCategory.toLowerCase() === cat.toLowerCase()
                    ? "bg-amber-500 text-black border-amber-400 shadow-[0_0_15px_rgba(245,158,11,0.4)]"
                    : "bg-[#0b0c12] text-neutral-400 border-neutral-800 hover:border-neutral-700 hover:text-white"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="shrink-0 ml-auto pl-2">
            {isSearchOpen ? (
              <div className="flex items-center gap-2 bg-[#0b0c12] border border-amber-500/60 rounded-2xl px-3 py-1.5 w-40 sm:w-56">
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
                className="bg-[#0b0c12] border border-neutral-800 hover:border-amber-500/50 px-3.5 py-2 rounded-2xl text-neutral-300 hover:text-amber-400 transition-all flex items-center gap-2 text-[11px] font-black uppercase tracking-wider"
              >
                <span>🔍</span>
                <span className="hidden sm:inline">Search</span>
              </button>
            )}
          </div>
        </div>

        {/* 2-Column Luxury Grid */}
        <div className="mt-4">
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
                          <span className="absolute top-2 left-2 bg-rose-950/95 text-rose-400 border border-rose-500/50 px-2.5 py-0.5 rounded-lg text-[9px] font-black uppercase tracking-wider shadow-lg backdrop-blur-sm">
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
        </div>
      </div>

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
              disabled={isSubmitting}
              className="bg-amber-500 hover:bg-amber-400 text-black px-5 py-2 rounded-2xl text-[11px] font-black uppercase tracking-widest transition-all duration-200 shadow-[0_0_15px_rgba(245,158,11,0.3)] active:scale-95"
            >
              {isSubmitting ? "Sending..." : "Order Now →"}
            </button>
          </div>
        </div>
      )}

      {/* High-Value Order Guest Details & Photo Verification Modal */}
      {isGuestModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-[#0b0c12] border border-amber-500/40 rounded-3xl p-5 w-full max-w-md shadow-2xl space-y-3.5 my-auto">
            <div className="flex items-center justify-between border-b border-neutral-800 pb-2.5">
              <div>
                <span className="text-[9px] font-black uppercase tracking-widest text-amber-400 block">
                  High-Value Order Verification
                </span>
                <h2 className="text-sm font-black uppercase tracking-wide text-white mt-0.5">
                  Guest Details & Photo (₦{cartTotal.toLocaleString()})
                </h2>
              </div>
              <button
                type="button"
                onClick={closeGuestModal}
                className="text-neutral-400 hover:text-white text-base"
              >
                ✕
              </button>
            </div>

            <p className="text-[11px] text-neutral-400 leading-relaxed">
              For orders of <strong className="text-amber-300">₦{HIGH_VALUE_THRESHOLD.toLocaleString()}</strong> or more on{" "}
              <strong className="text-white">Table / Suite #{tableNumber}</strong>, please enter your details and snap a quick verification photo for order security.
            </p>

            <form onSubmit={handleModalSubmit} className="space-y-3">
              <div>
                <label className="text-[10px] font-black uppercase tracking-wider text-neutral-400 block mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Enter guest full name"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full bg-[#12141e] border border-neutral-800 focus:border-amber-500 rounded-xl px-3 py-2 text-xs text-white placeholder-neutral-500 outline-none"
                />
              </div>

              <div>
                <label className="text-[10px] font-black uppercase tracking-wider text-neutral-400 block mb-1">
                  Phone / WhatsApp Number *
                </label>
                <input
                  type="tel"
                  required
                  placeholder="e.g. 08012345678"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className="w-full bg-[#12141e] border border-neutral-800 focus:border-amber-500 rounded-xl px-3 py-2 text-xs text-white placeholder-neutral-500 outline-none"
                />
              </div>

              {/* Camera Capture Box */}
              <div>
                <label className="text-[10px] font-black uppercase tracking-wider text-neutral-400 block mb-1">
                  Guest Photo *
                </label>

                <div className="bg-[#12141e] border border-neutral-800 rounded-2xl p-2.5 flex flex-col items-center gap-2">
                  {capturedPhotoDataUrl ? (
                    <>
                      <img
                        src={capturedPhotoDataUrl}
                        alt="Captured guest verification"
                        className="w-full h-40 object-cover rounded-xl border border-neutral-700"
                      />
                      <button
                        type="button"
                        onClick={retakePhoto}
                        className="text-[10px] font-black uppercase tracking-wider text-amber-400 hover:underline"
                      >
                        🔄 Retake Photo
                      </button>
                    </>
                  ) : isCameraActive ? (
                    <>
                      <video
                        ref={videoRef}
                        autoPlay
                        playsInline
                        muted
                        className="w-full h-40 object-cover rounded-xl border border-amber-500/40"
                      />
                      <button
                        type="button"
                        onClick={capturePhoto}
                        className="w-full bg-amber-500 hover:bg-amber-400 text-black py-2 rounded-xl text-[11px] font-black uppercase tracking-wider"
                      >
                        📸 Capture Photo
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={startCamera}
                      className="w-full bg-[#0b0c12] hover:bg-neutral-800 text-amber-400 border border-amber-500/30 py-3 rounded-xl text-[11px] font-black uppercase tracking-wider"
                    >
                      📸 Open Camera
                    </button>
                  )}
                  <canvas ref={canvasRef} className="hidden" />
                </div>
              </div>

              {modalError && (
                <p className="text-[11px] font-bold text-rose-400">{modalError}</p>
              )}

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={closeGuestModal}
                  className="flex-1 bg-neutral-800 text-neutral-300 py-2.5 rounded-xl text-xs font-black uppercase"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black py-2.5 rounded-xl text-xs font-black uppercase tracking-wider"
                >
                  {isSubmitting ? "Uploading..." : "Confirm & Order"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}