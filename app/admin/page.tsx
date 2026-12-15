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

  // PIN Lock Gate View
  if (!isUnlocked) {
    return (
      <div className="min-h-screen bg-[#030406] text-white font-sans flex items-center justify-center p-4">
        <div className="bg-[#0b0c12] border border-amber-500/40 rounded-2xl p-6 w-full max-w-sm shadow-2xl space-y-5 text-center">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-2xl mx-auto">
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
              className="w-full bg-[#12141e] border border-neutral-800 focus:border-amber-500 rounded-xl px-4 py-3 text-center text-lg font-mono tracking-[0.4em] text-white outline-none"
            />
            {pinError && (
              <p className="text-[11px] font-bold text-rose-400">
                Incorrect PIN. Please try again.
              </p>
            )}
            <button
              type="submit"
              className="w-full bg-amber-500 hover:bg-amber-400 text-black py-3 rounded-xl text-xs font-black uppercase tracking-wider transition-all"
            >
              Unlock Dashboard
            </button>
          </form>

          <Link
            href="/menu/1"
            className="inline-block text-[11px] text-neutral-500 hover:text-amber-400 font-bold uppercase tracking-wider"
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
      className="min-h-screen bg-[#030406] text-white font-sans selection:bg-amber-500/30 pb-20"
    >
      {newOrderAlert && (
        <div className="bg-amber-500 text-black px-4 py-2.5 font-black text-xs uppercase tracking-widest text-center shadow-2xl animate-bounce sticky top-0 z-50 border-b border-black flex items-center justify-center gap-3">
          <span>{newOrderAlert}</span>
          <button
            onClick={() => playAlertSound(true)}
            className="underline text-[10px] bg-black text-amber-400 px-2 py-0.5 rounded"
          >
            Test Sound
          </button>
        </div>
      )}

      <header className="sticky top-0 z-40 bg-[#0b0c12]/95 backdrop-blur-xl border-b border-neutral-800/90 px-4 md:px-8 py-3.5 shadow-2xl">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500 shadow-[0_0_10px_#f59e0b]" />
            <h1 className="text-lg font-black tracking-tight text-white uppercase">
              ADMIN CONTROL CENTER
            </h1>
          </div>

          <div className="flex items-center gap-2 flex-wrap justify-center">
            <Link
              href="/menu/1?from=admin"
              className="bg-[#12141e] hover:bg-neutral-800 text-amber-400 border border-amber-500/30 px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all"
            >
              🌐 Customer View
            </Link>

            <button
              onClick={toggleSound}
              className={`px-3 py-1.5 text-xs font-black uppercase rounded-xl border transition-all ${
                soundEnabled
                  ? "bg-amber-500/20 text-amber-400 border-amber-500/50"
                  : "bg-[#12141e] text-neutral-400 border-neutral-800"
              }`}
            >
              {soundEnabled ? "🔔 Alarm Active" : "🔕 Muted"}
            </button>

            <button
              onClick={() => fetchAllData(true)}
              disabled={isRefreshing}
              className="bg-amber-500 hover:bg-amber-400 text-black px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all"
            >
              {isRefreshing ? "Refreshing..." : "🔄 Refresh"}
            </button>

            <button
              onClick={handleLockAdmin}
              title="Lock Admin Dashboard"
              className="bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all"
            >
              🔒 Lock
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-4 md:px-8 mt-5">
        <div className="flex items-center gap-2 border-b border-neutral-800 pb-3 overflow-x-auto">
          <button
            onClick={() => setActiveTab("orders")}
            className={`px-4 py-2 rounded-xl text-xs font-black uppercase whitespace-nowrap transition-all ${
              activeTab === "orders"
                ? "bg-amber-500 text-black shadow-[0_0_12px_rgba(245,158,11,0.3)]"
                : "bg-[#0b0c12] text-neutral-400 border border-neutral-800"
            }`}
          >
            📋 Live Orders ({orders.filter((o) => isOpenOrderStatus(o.status)).length})
          </button>

          <button
            onClick={() => setActiveTab("menu")}
            className={`px-4 py-2 rounded-xl text-xs font-black uppercase whitespace-nowrap transition-all ${
              activeTab === "menu"
                ? "bg-amber-500 text-black shadow-[0_0_12px_rgba(245,158,11,0.3)]"
                : "bg-[#0b0c12] text-neutral-400 border border-neutral-800"
            }`}
          >
            🍽️ Menu Items ({menuItems.length})
          </button>

          <button
            onClick={() => setActiveTab("qrcodes")}
            className={`px-4 py-2 rounded-xl text-xs font-black uppercase whitespace-nowrap transition-all ${
              activeTab === "qrcodes"
                ? "bg-amber-500 text-black shadow-[0_0_12px_rgba(245,158,11,0.3)]"
                : "bg-[#0b0c12] text-neutral-400 border border-neutral-800"
            }`}
          >
            📱 QR Generator
          </button>
        </div>
      </div>

      <main className="max-w-6xl mx-auto px-4 md:px-8 mt-5">
        {activeTab === "orders" && (
          <div className="space-y-6">
            {/* Daily Revenue Summary Cards */}
            <div className="bg-[#0b0c12] border border-amber-500/30 rounded-2xl p-4 md:p-5 shadow-xl space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-neutral-800/80 pb-3">
                <div>
                  <h2 className="text-xs font-black uppercase tracking-widest text-amber-400">
                    💰 DAILY REVENUE SUMMARY (8:00 AM – 8:00 AM SHIFT)
                  </h2>
                  <p className="text-[11px] text-neutral-400 mt-0.5">
                    {shiftLabel}
                    {deletedCompletedCount > 0
                      ? ` • ${deletedCompletedCount} deleted completed card${
                          deletedCompletedCount === 1 ? "" : "s"
                        } still counted in shift revenue`
                      : ""}
                  </p>
                </div>

                <button
                  onClick={handleCopyDailyReport}
                  className="bg-[#12141e] hover:bg-neutral-800 text-amber-400 border border-amber-500/30 px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all self-start sm:self-auto"
                >
                  {copiedReport ? "✅ Copied Report!" : "📋 Copy Daily Report"}
                </button>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-[#12141e] border border-emerald-500/30 rounded-xl p-3.5">
                  <span className="text-[10px] font-black uppercase tracking-wider text-neutral-400 block">
                    Today&apos;s Revenue
                  </span>
                  <span className="text-lg md:text-xl font-black text-emerald-400 font-mono mt-1 block">
                    ₦{todaysRevenue.toLocaleString()}
                  </span>
                  <span className="text-[10px] text-neutral-500 mt-0.5 block">
                    From {todaysLedgerEntries.length} completed (8am–8am)
                  </span>
                </div>

                <div className="bg-[#12141e] border border-amber-500/30 rounded-xl p-3.5">
                  <span className="text-[10px] font-black uppercase tracking-wider text-neutral-400 block">
                    Pending Today
                  </span>
                  <span className="text-lg md:text-xl font-black text-amber-400 font-mono mt-1 block">
                    ₦{todaysPendingValue.toLocaleString()}
                  </span>
                  <span className="text-[10px] text-neutral-500 mt-0.5 block">
                    {todaysPendingOrders.length} active order{todaysPendingOrders.length === 1 ? "" : "s"}
                  </span>
                </div>

                <div className="bg-[#12141e] border border-neutral-800 rounded-xl p-3.5">
                  <span className="text-[10px] font-black uppercase tracking-wider text-neutral-400 block">
                    Walkouts Today
                  </span>
                  <span className="text-lg md:text-xl font-black text-rose-400 font-mono mt-1 block">
                    {todaysWalkoutOrders.length}
                  </span>
                  <span className="text-[10px] text-neutral-500 mt-0.5 block">
                    Of {todaysOrders.length} in current shift
                  </span>
                </div>

                <div className="bg-[#12141e] border border-neutral-800 rounded-xl p-3.5">
                  <span className="text-[10px] font-black uppercase tracking-wider text-neutral-400 block">
                    All-Time Revenue
                  </span>
                  <span className="text-lg md:text-xl font-black text-amber-300 font-mono mt-1 block">
                    ₦{allTimeCompletedRevenue.toLocaleString()}
                  </span>
                  <span className="text-[10px] text-neutral-500 mt-0.5 block">
                    Tamper-proof ledger total
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-xs font-black uppercase tracking-widest text-amber-400">
                LIVE ORDERS PANEL
              </h2>

              <div className="flex items-center gap-2 bg-[#0b0c12] border border-neutral-800 rounded-xl px-3 py-1.5 w-full sm:w-64">
                <span className="text-[10px] font-black uppercase tracking-wider text-neutral-400 shrink-0">
                  Staff:
                </span>
                <input
                  type="text"
                  placeholder="Attendant on duty..."
                  value={attendantName}
                  onChange={(e) => handleAttendantChange(e.target.value)}
                  className="bg-transparent text-xs text-white placeholder-neutral-500 outline-none w-full"
                />
              </div>
            </div>

            {loading ? (
              <div className="text-center py-12 text-amber-500/70 text-xs font-black uppercase tracking-widest animate-pulse">
                Loading Active Orders...
              </div>
            ) : orders.length === 0 ? (
              <div className="text-center py-12 bg-[#0b0c12] border border-neutral-800 rounded-2xl text-neutral-500 text-xs font-bold uppercase tracking-widest">
                No orders registered yet
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {orders.map((order) => {
                  const isWalkout = order.status === "Unpaid Walkout";

                  return (
                    <div
                      key={order.id}
                      className={`bg-[#0b0c12] border p-4 rounded-2xl flex flex-col justify-between shadow-xl transition-all ${
                        isWalkout
                          ? "border-rose-500/60"
                          : "border-neutral-800 hover:border-amber-500/50"
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between mb-2.5 gap-2">
                          <span className="bg-amber-500/10 text-amber-400 border border-amber-500/30 px-2.5 py-1 rounded-lg text-[10px] font-black uppercase">
                            Table #{order.table_number || "1"}
                          </span>

                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() => printOrderReceipt(order)}
                              title="Print Receipt"
                              className="bg-[#12141e] hover:bg-neutral-800 text-neutral-300 hover:text-amber-400 border border-neutral-700 px-2 py-0.5 rounded-md text-[9px] font-black uppercase transition-all"
                            >
                              🖨️ Receipt
                            </button>

                            <span
                              className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-md border ${
                                order.status === "Completed"
                                  ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                                  : order.status === "Cancelled" || isWalkout
                                  ? "bg-rose-500/10 text-rose-400 border-rose-500/30"
                                  : "bg-amber-500/10 text-amber-400 border-amber-500/30"
                              }`}
                            >
                              {order.status || "Pending"}
                            </span>
                          </div>
                        </div>

                        {/* Order & Staff Accountability Info */}
                        <div className="bg-[#12141e] border border-neutral-800/90 rounded-xl p-2.5 mb-3 text-[11px] space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-neutral-400 text-[10px] uppercase font-bold">
                              Attendant:
                            </span>
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="text-amber-300 font-semibold truncate">
                                {order.handled_by || attendantName.trim() || "Unassigned"}
                              </span>
                              {!order.handled_by && (
                                <button
                                  type="button"
                                  onClick={() => assignOrderAttendant(order.id)}
                                  className="bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 px-1.5 py-0.5 rounded text-[9px] font-black uppercase shrink-0"
                                >
                                  Assign
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-1 border-t border-neutral-800/60 text-[10px] text-neutral-500 font-mono">
                            <span>
                              Ref:{" "}
                              {order.device_session_id
                                ? order.device_session_id.slice(-8)
                                : order.id.slice(0, 8)}
                            </span>
                            <span>
                              {order.created_at
                                ? new Date(order.created_at).toLocaleTimeString([], {
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  })
                                : ""}
                            </span>
                          </div>
                        </div>

                        <div className="space-y-1.5 mb-3 max-h-32 overflow-y-auto pr-1">
                          {order.items?.map((item, idx) => (
                            <div key={idx} className="flex items-center justify-between text-xs">
                              <span className="text-neutral-200 truncate">
                                <strong className="text-amber-400 font-bold mr-1.5">
                                  {item.quantity}x
                                </strong>
                                {item.title}
                              </span>
                              <span className="text-neutral-400 font-mono text-[11px] shrink-0 ml-2">
                                ₦{(item.price || 0).toLocaleString()}
                              </span>
                            </div>
                          ))}
                        </div>

                        <div className="pt-2 border-t border-neutral-800/80 flex items-center justify-between">
                          <span className="text-[10px] font-black uppercase text-neutral-400">
                            Total
                          </span>
                          <span className="font-black text-amber-400 text-base font-mono">
                            ₦{(order.total_price || 0).toLocaleString()}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-4 gap-1.5 mt-4 pt-3 border-t border-neutral-800/80">
                        <button
                          onClick={() => updateOrderStatus(order.id, "Cancelled")}
                          className="bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border border-amber-500/30 py-1.5 rounded-lg text-[9px] font-black uppercase transition-all"
                        >
                          Cancel
                        </button>

                        <button
                          onClick={() => updateOrderStatus(order.id, "Unpaid Walkout")}
                          title="Flag as Unpaid Walkout"
                          className="bg-rose-950/60 hover:bg-rose-900/60 text-rose-300 border border-rose-500/40 py-1.5 rounded-lg text-[9px] font-black uppercase transition-all"
                        >
                          Walkout
                        </button>

                        <button
                          onClick={() => handleDeleteOrder(order.id)}
                          className="bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 py-1.5 rounded-lg text-[9px] font-black uppercase transition-all"
                        >
                          Delete
                        </button>

                        <button
                          onClick={() => updateOrderStatus(order.id, "Completed")}
                          className="bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 py-1.5 rounded-lg text-[9px] font-black uppercase transition-all"
                        >
                          Done
                        </button>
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
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-xs font-black uppercase tracking-widest text-amber-400">
                MENU ITEMS
              </h2>

              <button
                onClick={openAddModal}
                className="bg-amber-500 hover:bg-amber-400 text-black px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all w-full sm:w-auto"
              >
                + Add New Item
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {menuItems.map((item) => {
                const isAvailable = item.is_available !== false;

                return (
                  <div
                    key={item.id}
                    className={`bg-[#0b0c12] border p-4 rounded-2xl flex flex-col justify-between shadow-xl group transition-all ${
                      isAvailable
                        ? "border-neutral-800 hover:border-amber-500/50"
                        : "border-rose-500/30 opacity-80"
                    }`}
                  >
                    <div>
                      <div className="relative mb-3">
                        {item.image_url ? (
                          <img
                            src={item.image_url}
                            alt={item.title}
                            className={`w-full h-36 rounded-xl object-cover border border-neutral-800 ${
                              !isAvailable ? "grayscale" : ""
                            }`}
                          />
                        ) : (
                          <div className="w-full h-36 rounded-xl bg-[#12141e] border border-neutral-800 flex items-center justify-center text-3xl">
                            🍽️
                          </div>
                        )}

                        <button
                          onClick={() => toggleItemAvailability(item)}
                          className={`absolute top-2 right-2 px-2.5 py-1 rounded-lg text-[10px] font-black uppercase shadow-lg border backdrop-blur-md transition-all ${
                            isAvailable
                              ? "bg-emerald-950/90 text-emerald-400 border-emerald-500/40 hover:bg-emerald-900"
                              : "bg-rose-950/90 text-rose-400 border-rose-500/40 hover:bg-rose-900"
                          }`}
                        >
                          {isAvailable ? "🟢 In Stock" : "🔴 Sold Out"}
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-bold text-sm text-white truncate">
                          {item.title}
                        </h3>
                        <span className="text-[9px] font-black uppercase bg-amber-500/10 text-amber-400 border border-amber-500/20 px-2 py-0.5 rounded-md shrink-0">
                          {item.category || "Restaurant"}
                        </span>
                      </div>

                      <p className="font-black text-amber-400 text-base mt-2 font-mono">
                        ₦{(item.price || 0).toLocaleString()}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 mt-4 pt-3 border-t border-neutral-800/80">
                      <button
                        onClick={() => openEditModal(item)}
                        className="flex-1 bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border border-amber-500/30 py-1.5 rounded-lg text-[11px] font-black uppercase"
                      >
                        ✏️ Edit
                      </button>
                      <button
                        onClick={() => handleDeleteMenuItem(item)}
                        className="flex-1 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 py-1.5 rounded-lg text-[11px] font-black uppercase"
                      >
                        🗑️ Delete
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === "qrcodes" && (
          <div className="space-y-6 max-w-2xl mx-auto text-center">
            <div>
              <h2 className="text-xs font-black uppercase tracking-widest text-amber-400">
                DYNAMIC TABLE QR CODE GENERATOR
              </h2>
            </div>

            <div className="flex items-center justify-center flex-wrap gap-2">
              {Array.from({ length: 20 }, (_, i) => i + 1).map((tableNum) => (
                <button
                  key={tableNum}
                  onClick={() => setSelectedTable(tableNum)}
                  className={`w-10 h-10 rounded-xl text-xs font-black uppercase transition-all flex items-center justify-center border ${
                    selectedTable === tableNum
                      ? "bg-amber-500 text-black border-amber-400 scale-105"
                      : "bg-[#0b0c12] text-neutral-400 border-neutral-800"
                  }`}
                >
                  #{tableNum}
                </button>
              ))}
            </div>

            <div className="bg-[#0b0c12] border border-amber-500/30 p-6 rounded-2xl flex flex-col items-center shadow-xl space-y-4">
              <span className="text-[10px] font-black uppercase tracking-widest text-amber-400 bg-amber-500/10 px-3 py-1 rounded-lg border border-amber-500/20">
                TABLE #{selectedTable}
              </span>

              <div className="p-3 bg-[#030406] rounded-2xl border border-neutral-800">
                <img
                  src={currentQrUrl}
                  alt={`Table ${selectedTable} QR`}
                  className="w-48 h-48 rounded-xl object-contain"
                />
              </div>

              <div className="flex items-center gap-2.5 flex-wrap justify-center pt-2">
                <button
                  onClick={() => downloadQrCode("png")}
                  className="bg-amber-500 text-black px-3.5 py-2 rounded-xl text-xs font-black uppercase shadow-md"
                >
                  ⬇️ JPG
                </button>
                <button
                  onClick={() => downloadQrCode("svg")}
                  className="bg-[#12141e] text-amber-400 border border-amber-500/30 px-3.5 py-2 rounded-xl text-xs font-black uppercase shadow-md"
                >
                  ⬇️ SVG
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-3 overflow-y-auto">
          <div className="bg-[#0b0c12] border border-amber-500/40 p-5 rounded-2xl w-full max-w-lg shadow-2xl space-y-4 my-auto">
            <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
              <h3 className="text-sm font-black text-amber-400 uppercase tracking-wide">
                {editingItem ? "Edit Menu Item" : "Add New Menu Item"}
              </h3>
              <button onClick={closeModal} className="text-neutral-400 hover:text-white text-base">
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveMenuItem} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-black uppercase tracking-wider text-neutral-400 block mb-1">
                    Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    className="w-full bg-[#12141e] border border-neutral-800 rounded-xl p-2.5 text-xs text-white outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label className="text-[10px] font-black uppercase tracking-wider text-neutral-400 block mb-1">
                    Price (₦) *
                  </label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="any"
                    value={formData.price}
                    onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                    className="w-full bg-[#12141e] border border-neutral-800 rounded-xl p-2.5 text-xs text-white outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-black uppercase tracking-wider text-neutral-400 block mb-1">
                    Category *
                  </label>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    className="w-full bg-[#12141e] border border-neutral-800 rounded-xl p-2.5 text-xs text-white outline-none focus:border-amber-500"
                  >
                    <option value="Restaurant">Restaurant</option>
                    <option value="Bar">Bar</option>
                    <option value="Hotel">Hotel</option>
                  </select>
                </div>

                <div>
                  <label className="text-[10px] font-black uppercase tracking-wider text-neutral-400 block mb-1">
                    Stock Status
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setFormData({ ...formData, is_available: !formData.is_available })
                    }
                    className={`w-full rounded-xl p-2.5 text-xs font-black uppercase border transition-all ${
                      formData.is_available
                        ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/40"
                        : "bg-rose-500/10 text-rose-400 border-rose-500/40"
                    }`}
                  >
                    {formData.is_available ? "🟢 In Stock" : "🔴 Sold Out"}
                  </button>
                </div>
              </div>

              <div>
                <label className="text-[10px] font-black uppercase tracking-wider text-neutral-400 block mb-1">
                  Upload Item Photo
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  disabled={uploadingImage}
                  className="w-full bg-[#12141e] border border-neutral-800 rounded-xl p-2 text-xs text-neutral-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-amber-500 file:text-black file:font-black file:text-[10px] file:uppercase hover:file:bg-amber-400 cursor-pointer"
                />
                {uploadingImage && (
                  <p className="text-[10px] font-bold text-amber-400 mt-1.5 animate-pulse">
                    Uploading photo to Supabase Storage...
                  </p>
                )}
              </div>

              <div>
                <label className="text-[10px] font-black uppercase tracking-wider text-neutral-400 block mb-1">
                  Image URL (Auto-filled on upload or paste link)
                </label>
                <input
                  type="url"
                  value={formData.image_url}
                  onChange={(e) => setFormData({ ...formData, image_url: e.target.value })}
                  className="w-full bg-[#12141e] border border-neutral-800 rounded-xl p-2.5 text-xs text-white outline-none focus:border-amber-500"
                />
                {formData.image_url && (
                  <img
                    src={formData.image_url}
                    alt="Preview"
                    className="w-full h-28 object-cover rounded-xl border border-neutral-800 mt-2"
                  />
                )}
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={closeModal}
                  className="flex-1 bg-neutral-800 text-neutral-300 py-2.5 rounded-xl text-xs font-black uppercase"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || uploadingImage}
                  className="flex-1 bg-amber-500 disabled:opacity-50 text-black py-2.5 rounded-xl text-xs font-black uppercase tracking-wider"
                >
                  {uploadingImage ? "Uploading..." : isSubmitting ? "Saving..." : "Save Item"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}