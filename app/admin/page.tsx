"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || "",
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ""
);

const STORAGE_BUCKET = "menu-images";
const ADMIN_PIN = process.env.NEXT_PUBLIC_ADMIN_PIN || "1234";
const ALERT_SOUND_URL = "https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3";
const SHIFT_START_HOUR = 8; // 8:00 AM to 8:00 AM 24-hour shift

interface MenuItem {
  id: string;
  title: string;
  price: number;
  category: string;
  image_url?: string | null;
  description?: string | null;
  is_available?: boolean;
}

interface CartItem {
  id: string;
  title?: string;
  price: number;
  quantity: number;
}

interface Order {
  id: string;
  table_number: string;
  items: CartItem[];
  total_price: number;
  status: string;
  created_at: string;
  customer_name?: string | null;
  customer_phone?: string | null;
  guest_photo_url?: string | null;
  handled_by?: string | null;
  device_session_id?: string | null;
  payment_status?: string | null;
}

interface RevenueLedgerEntry {
  id: string;
  order_id: string;
  table_number?: string | null;
  total_price: number;
  handled_by?: string | null;
  completed_at: string;
}

function getCurrentShiftWindow(now = new Date(), shiftStartHour = SHIFT_START_HOUR) {
  const shiftStart = new Date(now);
  shiftStart.setHours(shiftStartHour, 0, 0, 0);

  if (now < shiftStart) {
    shiftStart.setDate(shiftStart.getDate() - 1);
  }

  const shiftEnd = new Date(shiftStart);
  shiftEnd.setDate(shiftEnd.getDate() + 1);

  return { shiftStart, shiftEnd };
}

export default function AdminDashboard() {
  // PIN Lock State
  const [isUnlocked, setIsUnlocked] = useState<boolean>(false);
  const [pinInput, setPinInput] = useState<string>("");
  const [pinError, setPinError] = useState<boolean>(false);

  const [activeTab, setActiveTab] = useState<"orders" | "menu" | "qrcodes">("orders");
  const [attendantName, setAttendantName] = useState<string>("");

  const [orders, setOrders] = useState<Order[]>([]);
  const [ledgerEntries, setLedgerEntries] = useState<RevenueLedgerEntry[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [baseUrl, setBaseUrl] = useState<string>("https://digital-menu-5rnq.vercel.app");
  const [selectedTable, setSelectedTable] = useState<number>(1);
  const [newOrderAlert, setNewOrderAlert] = useState<string | null>(null);
  const [copiedReport, setCopiedReport] = useState<boolean>(false);

  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [uploadingImage, setUploadingImage] = useState<boolean>(false);

  const [formData, setFormData] = useState({
    title: "",
    price: "",
    category: "Restaurant",
    image_url: "",
    description: "",
    is_available: true,
  });

  const knownOrderIdsRef = useRef<Set<string>>(new Set());
  const hasInitialOrdersLoadedRef = useRef<boolean>(false);
  const soundEnabledRef = useRef<boolean>(true);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  const playSynthChime = useCallback(() => {
    if (typeof window === "undefined") return;
    try {
      const AudioContextClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextClass) return;

      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioContextClass();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === "suspended") {
        ctx.resume().catch(() => {});
      }

      const now = ctx.currentTime;
      const notes = [880, 1174.66];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, now + idx * 0.14);

        gain.gain.setValueAtTime(0.001, now + idx * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.22, now + idx * 0.14 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 0.32);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now + idx * 0.14);
        osc.stop(now + idx * 0.14 + 0.34);
      });
    } catch {
      // Ignore audio context errors if blocked
    }
  }, []);

  const unlockAudio = useCallback(() => {
    if (typeof window === "undefined") return;
    if (!audioRef.current) {
      audioRef.current = new Audio(ALERT_SOUND_URL);
      audioRef.current.preload = "auto";
    }
    audioRef.current.load();

    try {
      const AudioContextClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioContextClass) {
        if (!audioCtxRef.current) {
          audioCtxRef.current = new AudioContextClass();
        }
        if (audioCtxRef.current.state === "suspended") {
          audioCtxRef.current.resume().catch(() => {});
        }
      }
    } catch {
      // Ignore
    }
  }, []);

  const playAlertSound = useCallback(
    (force = false) => {
      if (!force && !soundEnabledRef.current) return;

      unlockAudio();
      if (audioRef.current) {
        audioRef.current.currentTime = 0;
        audioRef.current.play().catch(() => {
          playSynthChime();
        });
      } else {
        playSynthChime();
      }
    },
    [playSynthChime, unlockAudio]
  );

  const triggerOrderNotification = useCallback(
    (tableNum?: string) => {
      setNewOrderAlert(`🔔 NEW ORDER RECEIVED FOR TABLE #${tableNum || "1"}!`);
      playAlertSound(false);
      setTimeout(() => setNewOrderAlert(null), 8000);
    },
    [playAlertSound]
  );

  useEffect(() => {
    if (typeof window !== "undefined") {
      if (sessionStorage.getItem("admin_unlocked") === "true") {
        setIsUnlocked(true);
      }
      const savedStaff = sessionStorage.getItem("bar_attendant_name");
      if (savedStaff) {
        setAttendantName(savedStaff);
      }
      setBaseUrl(window.location.origin);
      audioRef.current = new Audio(ALERT_SOUND_URL);
      audioRef.current.preload = "auto";
      audioRef.current.load();
    }
  }, []);

  const handleAttendantChange = (value: string) => {
    setAttendantName(value);
    if (typeof window !== "undefined") {
      sessionStorage.setItem("bar_attendant_name", value);
    }
  };

  const handlePinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    unlockAudio();
    if (pinInput.trim() === ADMIN_PIN) {
      sessionStorage.setItem("admin_unlocked", "true");
      setIsUnlocked(true);
      setPinError(false);
      setPinInput("");
      if (soundEnabledRef.current) {
        playSynthChime();
      }
    } else {
      setPinError(true);
      setPinInput("");
    }
  };

  const handleLockAdmin = () => {
    sessionStorage.removeItem("admin_unlocked");
    setIsUnlocked(false);
    setPinInput("");
  };

  const fetchAllData = useCallback(
    async (manualRefresh = false) => {
      if (manualRefresh) setIsRefreshing(true);

      const [ordersRes, menuRes, ledgerRes] = await Promise.all([
        supabase.from("orders").select("*").order("created_at", { ascending: false }),
        supabase.from("menu_items").select("*").order("created_at", { ascending: false }),
        supabase.from("revenue_ledger").select("*").order("completed_at", { ascending: false }),
      ]);

      if (!ordersRes.error && ordersRes.data) {
        const fetchedOrders = ordersRes.data as Order[];

        if (!hasInitialOrdersLoadedRef.current) {
          knownOrderIdsRef.current = new Set(fetchedOrders.map((o) => o.id));
          hasInitialOrdersLoadedRef.current = true;
        } else {
          const brandNewOrders = fetchedOrders.filter(
            (o) => !knownOrderIdsRef.current.has(o.id)
          );
          if (brandNewOrders.length > 0) {
            brandNewOrders.forEach((o) => knownOrderIdsRef.current.add(o.id));
            triggerOrderNotification(brandNewOrders[0]?.table_number);
          }
        }

        setOrders(fetchedOrders);
      }

      if (!menuRes.error && menuRes.data) {
        setMenuItems(menuRes.data as MenuItem[]);
      }

      if (!ledgerRes.error && ledgerRes.data) {
        setLedgerEntries(ledgerRes.data as RevenueLedgerEntry[]);
      }

      setLoading(false);
      setIsRefreshing(false);
    },
    [triggerOrderNotification]
  );

  const toggleSound = () => {
    const nextState = !soundEnabled;
    setSoundEnabled(nextState);
    soundEnabledRef.current = nextState;
    if (nextState) {
      playAlertSound(true);
    }
  };

  useEffect(() => {
    if (!isUnlocked) return;

    fetchAllData();

    const channel = supabase
      .channel("realtime-admin-hub")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "orders" },
        (payload) => {
          const newOrd = payload.new as Order;
          const alreadySeen = knownOrderIdsRef.current.has(newOrd.id);
          knownOrderIdsRef.current.add(newOrd.id);

          setOrders((prev) => {
            if (prev.some((o) => o.id === newOrd.id)) return prev;
            return [newOrd, ...prev];
          });

          if (!alreadySeen) {
            triggerOrderNotification(newOrd.table_number);
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "orders" },
        (payload) => {
          const updatedOrd = payload.new as Order;
          setOrders((prev) =>
            prev.map((o) => (o.id === updatedOrd.id ? updatedOrd : o))
          );
          fetchAllData();
        }
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "orders" },
        (payload) => {
          const deletedId = (payload.old as { id?: string })?.id;
          if (deletedId) {
            knownOrderIdsRef.current.delete(deletedId);
            setOrders((prev) => prev.filter((o) => o.id !== deletedId));
          }
          fetchAllData();
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "revenue_ledger" },
        () => fetchAllData()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "menu_items" },
        () => fetchAllData()
      )
      .subscribe();

    const pollInterval = setInterval(() => {
      fetchAllData();
    }, 4000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        fetchAllData();
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      clearInterval(pollInterval);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      supabase.removeChannel(channel);
    };
  }, [isUnlocked, fetchAllData, triggerOrderNotification]);

  const deleteStorageFileFromUrl = async (url?: string | null) => {
    if (!url) return;
    const marker = `/storage/v1/object/public/${STORAGE_BUCKET}/`;
    const markerIdx = url.indexOf(marker);
    if (markerIdx === -1) return;

    const filePath = decodeURIComponent(url.slice(markerIdx + marker.length).split("?")[0]);
    if (!filePath) return;

    const { error } = await supabase.storage.from(STORAGE_BUCKET).remove([filePath]);
    if (error) {
      console.warn("Storage cleanup warning:", error.message);
    }
  };

  const assignOrderAttendant = async (orderId: string) => {
    const staffLabel = attendantName.trim();
    if (!staffLabel) {
      alert("Enter an attendant name in the STAFF box first.");
      return;
    }

    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, handled_by: staffLabel } : o))
    );

    const { error } = await supabase
      .from("orders")
      .update({ handled_by: staffLabel })
      .eq("id", orderId);

    if (error) {
      console.error("Failed to assign attendant:", error.message);
      fetchAllData();
    }
  };

  const updateOrderStatus = async (id: string, status: string) => {
    const staffLabel = attendantName.trim() || null;

    setOrders((prev) =>
      prev.map((o) =>
        o.id === id ? { ...o, status, handled_by: staffLabel || o.handled_by || null } : o
      )
    );

    const updatePayload: { status: string; handled_by?: string | null } = { status };
    if (staffLabel) {
      updatePayload.handled_by = staffLabel;
    }

    const { error } = await supabase.from("orders").update(updatePayload).eq("id", id);

    if (error) {
      console.error("Failed to update status in Supabase:", error.message);
      fetchAllData();
      return;
    }

    if (status === "Completed") {
      await fetchAllData();
    }
  };

  const handleDeleteOrder = async (id: string) => {
    if (
      !confirm(
        "Are you sure you want to delete this order card from the live view? Completed revenue in the ledger will remain intact."
      )
    )
      return;
    const { error } = await supabase.from("orders").delete().eq("id", id);
    if (!error) {
      knownOrderIdsRef.current.delete(id);
      setOrders((prev) => prev.filter((o) => o.id !== id));
      await fetchAllData();
    }
  };

  const printOrderReceipt = (order: Order) => {
    const printWindow = window.open("", "_blank", "width=380,height=650");
    if (!printWindow) {
      alert("Please allow pop-ups in your browser to print receipts.");
      return;
    }

    const orderDate = order.created_at
      ? new Date(order.created_at).toLocaleString("en-NG", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        })
      : new Date().toLocaleString();

    const itemsRows = (order.items || [])
      .map(
        (item) => `
        <tr>
          <td style="padding: 4px 0; vertical-align: top;">${item.quantity}x ${item.title || "Item"}</td>
          <td style="padding: 4px 0; text-align: right; white-space: nowrap;">₦${(
            (item.price || 0) * (item.quantity || 1)
          ).toLocaleString()}</td>
        </tr>`
      )
      .join("");

    const guestLine =
      order.customer_name || order.customer_phone
        ? `<div class="center" style="font-size: 10px; margin-top: 4px;">Guest: ${
            order.customer_name || "N/A"
          }${order.customer_phone ? ` (${order.customer_phone})` : ""}</div>`
        : "";

    const staffName = (order.handled_by || attendantName || "").trim();
    const staffLine = staffName
      ? `<div class="center" style="font-size: 10px; margin-top: 2px;">Attendant: ${staffName}</div>`
      : `<div class="center" style="font-size: 10px; margin-top: 2px;">Attendant: Unassigned</div>`;

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Receipt - Table #${order.table_number || "1"}</title>
          <style>
            body {
              font-family: 'Courier New', Courier, monospace;
              width: 280px;
              margin: 0 auto;
              padding: 16px 8px;
              color: #000;
              font-size: 12px;
            }
            .center { text-align: center; }
            .bold { font-weight: bold; }
            .divider { border-top: 1px dashed #000; margin: 10px 0; }
            table { width: 100%; border-collapse: collapse; }
            .total-row td { font-size: 15px; font-weight: bold; padding-top: 6px; }
            @media print {
              body { width: 100%; margin: 0; padding: 0; }
            }
          </style>
        </head>
        <body>
          <div class="center bold" style="font-size: 16px;">ORDER RECEIPT</div>
          <div class="center" style="margin-top: 4px;">Table #${order.table_number || "1"}</div>
          <div class="center" style="font-size: 10px; margin-top: 2px;">${orderDate}</div>
          <div class="center" style="font-size: 10px;">Order ID: ${order.id.slice(0, 8).toUpperCase()}</div>
          ${guestLine}
          ${staffLine}
          <div class="divider"></div>
          <table>
            <tbody>
              ${itemsRows}
            </tbody>
          </table>
          <div class="divider"></div>
          <table>
            <tr class="total-row">
              <td>TOTAL</td>
              <td style="text-align: right;">₦${(order.total_price || 0).toLocaleString()}</td>
            </tr>
          </table>
          <div class="divider"></div>
          <div class="center" style="font-size: 11px;">Status: ${(order.status || "Pending").toUpperCase()}</div>
          <div class="center" style="font-size: 11px; margin-top: 8px;">Thank you for your patronage!</div>
          <script>
            window.onload = function() {
              window.print();
              setTimeout(function() { window.close(); }, 300);
            };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  const toggleItemAvailability = async (item: MenuItem) => {
    const currentStatus = item.is_available !== false;
    const nextStatus = !currentStatus;

    setMenuItems((prev) =>
      prev.map((m) => (m.id === item.id ? { ...m, is_available: nextStatus } : m))
    );

    const { error } = await supabase
      .from("menu_items")
      .update({ is_available: nextStatus })
      .eq("id", item.id);

    if (error) {
      alert(
        `Could not update stock status: ${error.message}\n\nMake sure the "is_available" column exists on menu_items in Supabase.`
      );
      fetchAllData();
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingImage(true);
    const fileExt = file.name.split(".").pop();
    const fileName = `${Date.now()}-${Math.random().toString(36).substring(2, 8)}.${fileExt}`;

    const { error: uploadError } = await supabase.storage
      .from(STORAGE_BUCKET)
      .upload(fileName, file, { upsert: true });

    if (uploadError) {
      alert("Image upload failed: " + uploadError.message);
      setUploadingImage(false);
      return;
    }

    if (formData.image_url && formData.image_url !== editingItem?.image_url) {
      await deleteStorageFileFromUrl(formData.image_url);
    }

    const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(fileName);

    setFormData((prev) => ({ ...prev, image_url: data.publicUrl }));
    setUploadingImage(false);
  };

  const handleSaveMenuItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    const nextImageUrl = formData.image_url.trim() ? formData.image_url.trim() : null;

    const payload = {
      title: formData.title.trim(),
      price: parseFloat(formData.price) || 0,
      category: formData.category,
      image_url: nextImageUrl,
      description: formData.description.trim() ? formData.description.trim() : null,
      is_available: formData.is_available,
    };

    if (editingItem) {
      const oldImageUrl = editingItem.image_url;
      const { error } = await supabase
        .from("menu_items")
        .update(payload)
        .eq("id", editingItem.id);

      if (!error && oldImageUrl && oldImageUrl !== nextImageUrl) {
        await deleteStorageFileFromUrl(oldImageUrl);
      }
    } else {
      await supabase.from("menu_items").insert([payload]);
    }

    await fetchAllData();
    setIsSubmitting(false);
    closeModal();
  };

  const handleDeleteMenuItem = async (item: MenuItem) => {
    if (!confirm(`Are you sure you want to delete "${item.title}"?`)) return;

    const { error } = await supabase.from("menu_items").delete().eq("id", item.id);
    if (!error) {
      await deleteStorageFileFromUrl(item.image_url);
      fetchAllData();
    } else {
      alert("Failed to delete item: " + error.message);
    }
  };

  const openAddModal = () => {
    setEditingItem(null);
    setFormData({
      title: "",
      price: "",
      category: "Restaurant",
      image_url: "",
      description: "",
      is_available: true,
    });
    setIsAddModalOpen(true);
  };

  const openEditModal = (item: MenuItem) => {
    setEditingItem(item);
    setFormData({
      title: item.title,
      price: item.price.toString(),
      category: item.category || "Restaurant",
      image_url: item.image_url || "",
      description: item.description || "",
      is_available: item.is_available !== false,
    });
    setIsAddModalOpen(true);
  };

  const closeModal = async () => {
    if (formData.image_url && formData.image_url !== editingItem?.image_url) {
      await deleteStorageFileFromUrl(formData.image_url);
    }
    setIsAddModalOpen(false);
    setEditingItem(null);
    setUploadingImage(false);
  };

  const downloadQrCode = async (format: "png" | "svg") => {
    const qrApiUrl = `https://api.qrserver.com/v1/create-qr-code/?size=500x500&data=${encodeURIComponent(
      `${baseUrl}/menu/${selectedTable}`
    )}&color=f59e0b&bgcolor=0b0c12&format=${format}`;

    try {
      const response = await fetch(qrApiUrl);
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);

      const anchor = document.createElement("a");
      anchor.href = blobUrl;
      anchor.download = `table-${selectedTable}-qr.${format === "png" ? "jpg" : "svg"}`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(blobUrl);
    } catch {
      window.open(qrApiUrl, "_blank");
    }
  };

  const currentQrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(
    `${baseUrl}/menu/${selectedTable}`
  )}&color=f59e0b&bgcolor=0b0c12`;

  // Glassmorphic PIN Lock Gate View
  if (!isUnlocked) {
    return (
      <div className="min-h-screen bg-[radial-gradient(circle_at_20%_15%,rgba(245,158,11,0.16),transparent_40%),radial-gradient(circle_at_80%_80%,rgba(16,185,129,0.09),transparent_42%),linear-gradient(180deg,#07080d_0%,#030406_100%)] text-white font-sans flex items-center justify-center p-4">
        <div className="bg-white/[0.04] backdrop-blur-2xl border border-white/10 shadow-[0_24px_60px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.1)] rounded-3xl p-7 w-full max-w-sm space-y-5 text-center">
          <div className="w-14 h-14 rounded-2xl bg-amber-500/15 backdrop-blur-md border border-amber-400/30 shadow-[0_0_25px_rgba(245,158,11,0.2)] flex items-center justify-center text-2xl mx-auto">
            🔐
          </div>
          <div>
            <h1 className="text-base font-black uppercase tracking-wider text-white">
              ADMIN ACCESS LOCKED
            </h1>
            <p className="text-xs text-neutral-400 mt-1">
              Enter your staff PIN to open the Control Center
            </p>
          </div>

          <form onSubmit={handlePinSubmit} className="space-y-3">
            <input
              type="password"
              inputMode="numeric"
              autoFocus
              placeholder="Enter Admin PIN"
              value={pinInput}
              onChange={(e) => {
                setPinInput(e.target.value);
                if (pinError) setPinError(false);
              }}
              className="w-full bg-white/[0.04] backdrop-blur-md border border-white/10 focus:border-amber-400/60 focus:bg-white/[0.06] rounded-2xl px-4 py-3 text-center text-lg font-mono tracking-[0.4em] text-white outline-none transition-all"
            />
            {pinError && (
              <p className="text-[11px] font-bold text-rose-400">
                Incorrect PIN. Please try again.
              </p>
            )}
            <button
              type="submit"
              className="w-full bg-amber-500/90 hover:bg-amber-400 text-black py-3 rounded-2xl text-xs font-black uppercase tracking-wider shadow-[0_8px_24px_rgba(245,158,11,0.28)] transition-all"
            >
              Unlock Dashboard
            </button>
          </form>

          <Link
            href="/menu/1"
            className="inline-block text-[11px] text-neutral-400 hover:text-amber-400 font-bold uppercase tracking-wider transition-colors"
          >
            ← Back to Customer Menu
          </Link>
        </div>
      </div>
    );
  }

  const isOpenOrderStatus = (status?: string) =>
    status !== "Completed" && status !== "Cancelled" && status !== "Unpaid Walkout";

  // 8:00 AM to 8:00 AM 24-hour shift window
  const { shiftStart, shiftEnd } = getCurrentShiftWindow(new Date(), SHIFT_START_HOUR);

  const todaysLedgerEntries = ledgerEntries.filter((entry) => {
    if (!entry.completed_at) return false;
    const completedTime = new Date(entry.completed_at);
    return completedTime >= shiftStart && completedTime < shiftEnd;
  });

  const todaysOrders = orders.filter((o) => {
    if (!o.created_at) return false;
    const createdTime = new Date(o.created_at);
    return createdTime >= shiftStart && createdTime < shiftEnd;
  });

  const todaysPendingOrders = todaysOrders.filter((o) => isOpenOrderStatus(o.status));
  const todaysWalkoutOrders = todaysOrders.filter((o) => o.status === "Unpaid Walkout");

  const activeOrderIds = new Set(orders.map((o) => o.id));
  const deletedCompletedCount = todaysLedgerEntries.filter(
    (entry) => !activeOrderIds.has(entry.order_id)
  ).length;

  const todaysRevenue = todaysLedgerEntries.reduce(
    (sum, entry) => sum + (Number(entry.total_price) || 0),
    0
  );
  const todaysPendingValue = todaysPendingOrders.reduce(
    (sum, o) => sum + (Number(o.total_price) || 0),
    0
  );
  const allTimeCompletedRevenue = ledgerEntries.reduce(
    (sum, entry) => sum + (Number(entry.total_price) || 0),
    0
  );

  const shiftLabel = `${shiftStart.toLocaleDateString("en-NG", {
    weekday: "short",
    day: "numeric",
    month: "short",
  })} 8:00 AM → ${shiftEnd.toLocaleDateString("en-NG", {
    weekday: "short",
    day: "numeric",
    month: "short",
  })} 8:00 AM`;

  const handleCopyDailyReport = () => {
    const report = [
      `📊 SHIFT SALES SUMMARY (${shiftLabel})`,
      ...(attendantName.trim() ? [`• Attendant on Duty: ${attendantName.trim()}`] : []),
      `• Shift Revenue (8am–8am): ₦${todaysRevenue.toLocaleString()}`,
      `• Completed Orders (Shift): ${todaysLedgerEntries.length}`,
      `• Pending Orders (Shift): ${todaysPendingOrders.length} (₦${todaysPendingValue.toLocaleString()})`,
      `• Walkouts (Shift): ${todaysWalkoutOrders.length}`,
      ...(deletedCompletedCount > 0
        ? [`• Deleted Completed Order Cards (Preserved in Revenue): ${deletedCompletedCount}`]
        : []),
      `• All-Time Completed Revenue: ₦${allTimeCompletedRevenue.toLocaleString()}`,
    ].join("\n");

    navigator.clipboard.writeText(report);
    setCopiedReport(true);
    setTimeout(() => setCopiedReport(false), 3000);
  };

  return (
    <div
      onClick={unlockAudio}
      className="min-h-screen bg-[radial-gradient(circle_at_12%_8%,rgba(245,158,11,0.14),transparent_38%),radial-gradient(circle_at_88%_18%,rgba(16,185,129,0.08),transparent_40%),linear-gradient(180deg,#08090e_0%,#030406_100%)] text-white font-sans selection:bg-amber-500/30 pb-20 tabular-nums"
    >
      {newOrderAlert && (
        <div className="bg-amber-500/95 backdrop-blur-md text-black px-4 py-2.5 font-black text-xs uppercase tracking-widest text-center shadow-2xl animate-bounce sticky top-0 z-50 border-b border-black/20 flex items-center justify-center gap-3">
          <span>{newOrderAlert}</span>
          <button
            onClick={() => playAlertSound(true)}
            className="underline text-[10px] bg-black/90 text-amber-400 px-2.5 py-0.5 rounded-lg"
          >
            Test Sound
          </button>
        </div>
      )}

      {/* Glassmorphic Header */}
      <header className="sticky top-0 z-40 bg-[#0b0c12]/70 backdrop-blur-2xl border-b border-white/10 shadow-[0_8px_32px_rgba(0,0,0,0.45)] px-4 md:px-8 py-3.5">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400 shadow-[0_0_12px_#f59e0b]" />
            <h1 className="text-lg font-black tracking-tight text-white uppercase">
              ADMIN CONTROL CENTER
            </h1>
          </div>

          <div className="flex items-center gap-2 flex-wrap justify-center">
            <Link
              href="/menu/1?from=admin"
              className="bg-white/[0.05] hover:bg-white/[0.1] backdrop-blur-md text-amber-300 border border-amber-400/25 px-3.5 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all"
            >
              🌐 Customer View
            </Link>

            <button
              onClick={toggleSound}
              className={`px-3.5 py-1.5 text-xs font-black uppercase rounded-xl border backdrop-blur-md transition-all ${
                soundEnabled
                  ? "bg-amber-500/15 text-amber-300 border-amber-400/35 shadow-[0_0_16px_rgba(245,158,11,0.14)]"
                  : "bg-white/[0.04] text-neutral-400 border-white/10 hover:bg-white/[0.08]"
              }`}
            >
              {soundEnabled ? "🔔 Alarm Active" : "🔕 Muted"}
            </button>

            <button
              onClick={() => fetchAllData(true)}
              disabled={isRefreshing}
              className="bg-amber-500/90 hover:bg-amber-400 text-black px-3.5 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider shadow-[0_4px_18px_rgba(245,158,11,0.25)] transition-all"
            >
              {isRefreshing ? "Refreshing..." : "🔄 Refresh"}
            </button>

            <button
              onClick={handleLockAdmin}
              title="Lock Admin Dashboard"
              className="bg-rose-500/10 hover:bg-rose-500/20 backdrop-blur-md text-rose-300 border border-rose-400/25 px-3.5 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all"
            >
              🔒 Lock
            </button>
          </div>
        </div>
      </header>

      {/* Responsive Glassmorphic Navigation Tabs (no awkward edge clipping on narrow screens) */}
      <div className="max-w-6xl mx-auto px-4 md:px-8 mt-5">
        <div className="grid grid-cols-3 sm:inline-flex items-center gap-1.5 sm:gap-2.5 border-b border-white/10 pb-3.5 w-full sm:w-auto">
          <button
            onClick={() => setActiveTab("orders")}
            className={`px-2.5 sm:px-4 py-2 rounded-xl text-[10px] sm:text-xs font-black uppercase whitespace-nowrap text-center transition-all ${
              activeTab === "orders"
                ? "bg-amber-500/95 text-black shadow-[0_0_20px_rgba(245,158,11,0.35)]"
                : "bg-white/[0.04] hover:bg-white/[0.08] backdrop-blur-md text-neutral-300 border border-white/10"
            }`}
          >
            📋 Orders ({orders.filter((o) => isOpenOrderStatus(o.status)).length})
          </button>

          <button
            onClick={() => setActiveTab("menu")}
            className={`px-2.5 sm:px-4 py-2 rounded-xl text-[10px] sm:text-xs font-black uppercase whitespace-nowrap text-center transition-all ${
              activeTab === "menu"
                ? "bg-amber-500/95 text-black shadow-[0_0_20px_rgba(245,158,11,0.35)]"
                : "bg-white/[0.04] hover:bg-white/[0.08] backdrop-blur-md text-neutral-300 border border-white/10"
            }`}
          >
            🍽️ Menu ({menuItems.length})
          </button>

          <button
            onClick={() => setActiveTab("qrcodes")}
            className={`px-2.5 sm:px-4 py-2 rounded-xl text-[10px] sm:text-xs font-black uppercase whitespace-nowrap text-center transition-all ${
              activeTab === "qrcodes"
                ? "bg-amber-500/95 text-black shadow-[0_0_20px_rgba(245,158,11,0.35)]"
                : "bg-white/[0.04] hover:bg-white/[0.08] backdrop-blur-md text-neutral-300 border border-white/10"
            }`}
          >
            📱 QR Codes
          </button>
        </div>
      </div>

      <main className="max-w-6xl mx-auto px-4 md:px-8 mt-6">
        {activeTab === "orders" && (
          <div className="space-y-6">
            {/* Glassmorphic Daily Revenue Summary Panel */}
            <div className="bg-white/[0.04] backdrop-blur-2xl border border-white/10 shadow-[0_20px_50px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.08)] rounded-3xl p-4 md:p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-3.5">
                <div>
                  <h2 className="text-xs sm:text-sm font-black uppercase tracking-wider text-amber-300 flex items-center gap-2">
                    <span>💰</span>
                    <span>DAILY REVENUE SUMMARY (8:00 AM – 8:00 AM SHIFT)</span>
                  </h2>
                  <p className="text-[11px] text-neutral-400 mt-0.5">{shiftLabel}</p>
                </div>

                <button
                  onClick={handleCopyDailyReport}
                  className="bg-white/[0.05] hover:bg-white/[0.1] backdrop-blur-md text-amber-300 border border-amber-400/25 px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all self-start sm:self-auto"
                >
                  {copiedReport ? "✅ Report Copied!" : "📋 Copy Daily Report"}
                </button>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div className="bg-white/[0.03] hover:bg-white/[0.05] backdrop-blur-xl rounded-2xl p-4 border border-emerald-400/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] transition-all">
                  <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-emerald-300/90">
                    Today&apos;s Revenue
                  </p>
                  <p className="text-xl sm:text-2xl font-black text-emerald-400 mt-1.5">
                    ₦{todaysRevenue.toLocaleString()}
                  </p>
                  <p className="text-[10px] sm:text-[11px] text-neutral-400 mt-1">
                    From {todaysLedgerEntries.length} completed (8am–8am)
                  </p>
                </div>

                <div className="bg-white/[0.03] hover:bg-white/[0.05] backdrop-blur-xl rounded-2xl p-4 border border-amber-400/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] transition-all">
                  <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-amber-300/90">
                    Pending Today
                  </p>
                  <p className="text-xl sm:text-2xl font-black text-amber-400 mt-1.5">
                    ₦{todaysPendingValue.toLocaleString()}
                  </p>
                  <p className="text-[10px] sm:text-[11px] text-neutral-400 mt-1">
                    {todaysPendingOrders.length} active orders
                  </p>
                </div>

                <div className="bg-white/[0.03] hover:bg-white/[0.05] backdrop-blur-xl rounded-2xl p-4 border border-rose-400/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] transition-all">
                  <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-rose-300/90">
                    Walkouts Today
                  </p>
                  <p className="text-xl sm:text-2xl font-black text-rose-400 mt-1.5">
                    {todaysWalkoutOrders.length}
                  </p>
                  <p className="text-[10px] sm:text-[11px] text-neutral-400 mt-1">
                    Of {todaysOrders.length} in current shift
                  </p>
                </div>

                <div className="bg-white/[0.03] hover:bg-white/[0.05] backdrop-blur-xl rounded-2xl p-4 border border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] transition-all">
                  <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-neutral-300">
                    All-Time Revenue
                  </p>
                  <p className="text-xl sm:text-2xl font-black text-amber-300 mt-1.5">
                    ₦{allTimeCompletedRevenue.toLocaleString()}
                  </p>
                  <p className="text-[10px] sm:text-[11px] text-neutral-400 mt-1">
                    Tamper-proof ledger total
                  </p>
                </div>
              </div>

              {deletedCompletedCount > 0 && (
                <div className="bg-amber-500/10 backdrop-blur-md border border-amber-400/25 rounded-2xl px-4 py-2.5 text-[11px] text-amber-200 font-semibold">
                  🔒 {deletedCompletedCount} completed order card(s) were removed from the live view
                  during this shift, and their revenue remains preserved in the ledger.
                </div>
              )}
            </div>

            {/* Live Orders Header + Attendant Input */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-sm font-black uppercase tracking-wider text-amber-300">
                LIVE ORDERS PANEL
              </h2>
              <div className="flex items-center gap-2 bg-white/[0.04] backdrop-blur-xl border border-white/10 rounded-2xl px-3.5 py-2 shadow-lg">
                <label
                  htmlFor="attendant-input"
                  className="text-[11px] font-black uppercase tracking-wider text-neutral-400 whitespace-nowrap"
                >
                  Staff:
                </label>
                <input
                  id="attendant-input"
                  type="text"
                  placeholder="Attendant on duty..."
                  value={attendantName}
                  onChange={(e) => handleAttendantChange(e.target.value)}
                  className="bg-transparent text-xs font-bold text-white placeholder:text-neutral-500 outline-none w-40 sm:w-48"
                />
              </div>
            </div>

            {loading ? (
              <div className="text-center py-12 text-neutral-400 text-xs font-bold uppercase tracking-widest bg-white/[0.03] backdrop-blur-xl border border-white/10 rounded-3xl">
                Loading live orders...
              </div>
            ) : orders.length === 0 ? (
              <div className="bg-white/[0.03] backdrop-blur-2xl border border-white/10 shadow-[0_16px_40px_rgba(0,0,0,0.45)] rounded-3xl p-12 text-center">
                <p className="text-neutral-400 text-xs font-black uppercase tracking-widest">
                  NO ORDERS REGISTERED YET
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {orders.map((order) => {
                  const statusUpper = (order.status || "Pending").toUpperCase();
                  const isCompleted = order.status === "Completed";
                  const isCancelled = order.status === "Cancelled";
                  const isWalkout = order.status === "Unpaid Walkout";

                  const badgeStyle = isCompleted
                    ? "bg-emerald-500/15 text-emerald-300 border-emerald-400/35"
                    : isCancelled
                    ? "bg-neutral-500/20 text-neutral-300 border-neutral-400/30"
                    : isWalkout
                    ? "bg-rose-500/15 text-rose-300 border-rose-400/35"
                    : "bg-amber-500/15 text-amber-300 border-amber-400/35";

                  return (
                    <div
                      key={order.id}
                      className="bg-white/[0.04] hover:bg-white/[0.06] backdrop-blur-2xl border border-white/10 shadow-[0_16px_40px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.07)] rounded-3xl p-5 flex flex-col justify-between gap-4 transition-all"
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="bg-amber-500/15 text-amber-300 border border-amber-400/30 px-3 py-1 rounded-xl text-xs font-black uppercase tracking-wider">
                            TABLE #{order.table_number || "1"}
                          </span>

                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() => printOrderReceipt(order)}
                              className="bg-white/[0.05] hover:bg-white/[0.12] text-neutral-200 border border-white/10 px-2.5 py-1 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all"
                            >
                              🖨️ Receipt
                            </button>
                            <span
                              className={`px-2.5 py-1 rounded-xl text-[10px] font-black uppercase tracking-wider border ${badgeStyle}`}
                            >
                              {statusUpper}
                            </span>
                          </div>
                        </div>

                        <div className="bg-black/25 border border-white/10 rounded-2xl p-3 space-y-1 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-black uppercase tracking-wider text-neutral-400">
                              Attendant:
                            </span>
                            {order.handled_by ? (
                              <span className="font-bold text-amber-300">{order.handled_by}</span>
                            ) : (
                              <button
                                onClick={() => assignOrderAttendant(order.id)}
                                className="text-[10px] font-black uppercase text-amber-300 hover:underline"
                              >
                                + Assign Me
                              </button>
                            )}
                          </div>
                          <div className="flex items-center justify-between text-[10px] text-neutral-400">
                            <span>Ref: {order.id.slice(0, 8)}</span>
                            <span>
                              {order.created_at
                                ? new Date(order.created_at).toLocaleTimeString([], {
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  })
                                : ""}
                            </span>
                          </div>
                          {(order.customer_name || order.customer_phone) && (
                            <div className="text-[11px] text-neutral-300 pt-1 border-t border-white/10">
                              Guest: {order.customer_name || "N/A"}
                              {order.customer_phone ? ` • ${order.customer_phone}` : ""}
                            </div>
                          )}
                        </div>

                        <div className="space-y-1.5 border-t border-white/10 pt-2.5">
                          {(order.items || []).map((item, idx) => (
                            <div
                              key={`${order.id}-${item.id || idx}`}
                              className="flex items-center justify-between text-xs"
                            >
                              <span className="text-neutral-200 font-semibold">
                                <strong className="text-amber-300">{item.quantity}x</strong>{" "}
                                {item.title || "Item"}
                              </span>
                              <span className="text-neutral-300 font-bold">
                                ₦{((item.price || 0) * (item.quantity || 1)).toLocaleString()}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-3 border-t border-white/10 pt-3">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-black uppercase tracking-wider text-neutral-400">
                            Total
                          </span>
                          <span className="text-lg font-black text-amber-300">
                            ₦{(order.total_price || 0).toLocaleString()}
                          </span>
                        </div>

                        <div className="grid grid-cols-4 gap-1.5">
                          <button
                            onClick={() => updateOrderStatus(order.id, "Cancelled")}
                            className="bg-white/[0.04] hover:bg-white/[0.1] text-neutral-300 border border-white/10 py-2 rounded-xl text-[10px] font-black uppercase transition-all"
                          >
                            Cancel
                          </button>
                          <button
                            onClick={() => updateOrderStatus(order.id, "Unpaid Walkout")}
                            className="bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-400/25 py-2 rounded-xl text-[10px] font-black uppercase transition-all"
                          >
                            Walkout
                          </button>
                          <button
                            onClick={() => handleDeleteOrder(order.id)}
                            className="bg-rose-950/40 hover:bg-rose-900/50 text-rose-300 border border-rose-400/20 py-2 rounded-xl text-[10px] font-black uppercase transition-all"
                          >
                            Delete
                          </button>
                          <button
                            onClick={() => updateOrderStatus(order.id, "Completed")}
                            className="bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-400/35 py-2 rounded-xl text-[10px] font-black uppercase transition-all"
                          >
                            Done
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === "menu" && (
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-sm font-black uppercase tracking-wider text-amber-300">
                MENU CATALOG ({menuItems.length})
              </h2>
              <button
                onClick={openAddModal}
                className="bg-amber-500/90 hover:bg-amber-400 text-black px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider shadow-[0_6px_20px_rgba(245,158,11,0.28)] transition-all"
              >
                + Add New Item
              </button>
            </div>

            {menuItems.length === 0 ? (
              <div className="bg-white/[0.03] backdrop-blur-2xl border border-white/10 rounded-3xl p-12 text-center text-xs font-black uppercase tracking-widest text-neutral-400">
                No menu items added yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {menuItems.map((item) => {
                  const isAvailable = item.is_available !== false;
                  return (
                    <div
                      key={item.id}
                      className="bg-white/[0.04] hover:bg-white/[0.06] backdrop-blur-2xl border border-white/10 shadow-[0_16px_40px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.07)] rounded-3xl overflow-hidden flex flex-col justify-between transition-all"
                    >
                      <div>
                        {item.image_url && (
                          <img
                            src={item.image_url}
                            alt={item.title}
                            className="w-full h-40 object-cover border-b border-white/10"
                          />
                        )}
                        <div className="p-4 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-400/25">
                              {item.category || "Restaurant"}
                            </span>
                            <button
                              onClick={() => toggleItemAvailability(item)}
                              className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full border transition-all ${
                                isAvailable
                                  ? "bg-emerald-500/15 text-emerald-300 border-emerald-400/30"
                                  : "bg-rose-500/15 text-rose-300 border-rose-400/30"
                              }`}
                            >
                              {isAvailable ? "🟢 In Stock" : "🔴 Sold Out"}
                            </button>
                          </div>

                          <div className="flex items-baseline justify-between gap-2">
                            <h3 className="font-black text-sm text-white">{item.title}</h3>
                            <span className="font-black text-sm text-amber-300">
                              ₦{(item.price || 0).toLocaleString()}
                            </span>
                          </div>

                          {item.description && (
                            <p className="text-xs text-neutral-400 line-clamp-2">
                              {item.description}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="px-4 pb-4 flex items-center gap-2">
                        <button
                          onClick={() => openEditModal(item)}
                          className="flex-1 bg-white/[0.05] hover:bg-white/[0.1] text-white border border-white/10 py-2 rounded-xl text-[11px] font-black uppercase transition-all"
                        >
                          ✏️ Edit
                        </button>
                        <button
                          onClick={() => handleDeleteMenuItem(item)}
                          className="bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-400/25 px-3.5 py-2 rounded-xl text-[11px] font-black uppercase transition-all"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === "qrcodes" && (
          <div className="bg-white/[0.04] backdrop-blur-2xl border border-white/10 shadow-[0_20px_50px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.08)] rounded-3xl p-6 max-w-xl mx-auto text-center space-y-5">
            <div>
              <h2 className="text-base font-black uppercase tracking-wider text-amber-300">
                TABLE QR CODE GENERATOR
              </h2>
              <p className="text-xs text-neutral-400 mt-1">
                Select a table number to preview and download its menu QR code
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {Array.from({ length: 20 }, (_, idx) => idx + 1).map((tableNum) => (
                <button
                  key={tableNum}
                  onClick={() => setSelectedTable(tableNum)}
                  className={`w-9 h-9 rounded-xl text-xs font-black transition-all ${
                    selectedTable === tableNum
                      ? "bg-amber-500 text-black shadow-[0_0_16px_rgba(245,158,11,0.35)]"
                      : "bg-white/[0.04] hover:bg-white/[0.1] text-neutral-300 border border-white/10"
                  }`}
                >
                  {tableNum}
                </button>
              ))}
            </div>

            <div className="bg-black/35 border border-white/10 rounded-2xl p-5 inline-flex flex-col items-center gap-3">
              <img
                src={currentQrUrl}
                alt={`QR Code for Table ${selectedTable}`}
                className="w-52 h-52 rounded-xl"
              />
              <p className="text-xs font-black uppercase tracking-wider text-amber-300">
                Table #{selectedTable} — {baseUrl}/menu/{selectedTable}
              </p>
            </div>

            <div className="flex items-center justify-center gap-3">
              <button
                onClick={() => downloadQrCode("png")}
                className="bg-amber-500/90 hover:bg-amber-400 text-black px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider shadow-[0_6px_20px_rgba(245,158,11,0.25)] transition-all"
              >
                ⬇️ Download JPG
              </button>
              <button
                onClick={() => downloadQrCode("svg")}
                className="bg-white/[0.05] hover:bg-white/[0.1] backdrop-blur-md text-amber-300 border border-amber-400/25 px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all"
              >
                ⬇️ Download SVG
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Glassmorphic Add / Edit Menu Item Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#0e1018]/90 backdrop-blur-2xl border border-white/15 shadow-[0_24px_60px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,255,255,0.1)] rounded-3xl p-6 w-full max-w-md space-y-4">
            <h3 className="text-sm font-black uppercase tracking-wider text-amber-300">
              {editingItem ? "Edit Menu Item" : "Add New Menu Item"}
            </h3>

            <form onSubmit={handleSaveMenuItem} className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold uppercase text-neutral-400 mb-1">
                  Title
                </label>
                <input
                  type="text"
                  required
                  value={formData.title}
                  onChange={(e) => setFormData((prev) => ({ ...prev, title: e.target.value }))}
                  className="w-full bg-white/[0.04] border border-white/10 focus:border-amber-400/60 rounded-xl px-3 py-2 text-xs text-white outline-none transition-all"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-neutral-400 mb-1">
                    Price (₦)
                  </label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="any"
                    value={formData.price}
                    onChange={(e) => setFormData((prev) => ({ ...prev, price: e.target.value }))}
                    className="w-full bg-white/[0.04] border border-white/10 focus:border-amber-400/60 rounded-xl px-3 py-2 text-xs text-white outline-none transition-all"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-neutral-400 mb-1">
                    Category
                  </label>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData((prev) => ({ ...prev, category: e.target.value }))}
                    className="w-full bg-[#121520] border border-white/10 focus:border-amber-400/60 rounded-xl px-3 py-2 text-xs text-white outline-none transition-all"
                  >
                    <option value="Restaurant">Restaurant</option>
                    <option value="Bar">Bar</option>
                    <option value="Hotel">Hotel</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-neutral-400 mb-1">
                  Photo
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="w-full text-xs text-neutral-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-xl file:border file:border-white/15 file:text-xs file:font-bold file:bg-white/[0.06] file:text-amber-300 hover:file:bg-white/[0.12]"
                />
                {uploadingImage && (
                  <p className="text-[11px] text-amber-300 mt-1">Uploading image...</p>
                )}
                {formData.image_url && (
                  <img
                    src={formData.image_url}
                    alt="Preview"
                    className="mt-2 w-full h-28 object-cover rounded-xl border border-white/10"
                  />
                )}
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-neutral-400 mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={formData.description}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, description: e.target.value }))
                  }
                  className="w-full bg-white/[0.04] border border-white/10 focus:border-amber-400/60 rounded-xl px-3 py-2 text-xs text-white outline-none transition-all"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-neutral-200 font-semibold">
                <input
                  type="checkbox"
                  checked={formData.is_available}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, is_available: e.target.checked }))
                  }
                  className="rounded accent-amber-500"
                />
                Available for ordering
              </label>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeModal}
                  className="bg-white/[0.05] hover:bg-white/[0.1] text-neutral-300 border border-white/10 px-4 py-2 rounded-xl text-xs font-black uppercase transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || uploadingImage}
                  className="bg-amber-500/90 hover:bg-amber-400 text-black px-4 py-2 rounded-xl text-xs font-black uppercase transition-all"
                >
                  {isSubmitting ? "Saving..." : "Save Item"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}