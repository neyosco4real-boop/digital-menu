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
  description?: string | null;
  image_url?: string | null;
}

export default function AdminMenuPage() {
  const [items, setItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);

  // Form State
  const [title, setTitle] = useState("");
  const [price, setPrice] = useState("");
  const [category, setCategory] = useState("Restaurant");
  const [description, setDescription] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchMenuItems();
  }, []);

  const fetchMenuItems = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("menu_items")
      .select("*")
      .order("created_at", { ascending: false });

    if (!error && data) {
      setItems(data as MenuItem[]);
    }
    setLoading(false);
  };

  const handleOpenModal = (item?: MenuItem) => {
    if (item) {
      setEditingItem(item);
      setTitle(item.title || "");
      setPrice(item.price ? item.price.toString() : "");
      setCategory(item.category || "Restaurant");
      setDescription(item.description || "");
      setImageUrl(item.image_url || "");
    } else {
      setEditingItem(null);
      setTitle("");
      setPrice("");
      setCategory("Restaurant");
      setDescription("");
      setImageUrl("");
    }
    setIsModalOpen(true);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    try {
      setUploading(true);
      if (!e.target.files || e.target.files.length === 0) return;

      const file = e.target.files[0];
      const fileExt = file.name.split(".").pop();
      const fileName = `${Math.random()}.${fileExt}`;
      const filePath = `menu-items/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from("menu-images")
        .upload(filePath, file);

      if (uploadError) throw uploadError;

      const { data } = supabase.storage.from("menu-images").getPublicUrl(filePath);
      setImageUrl(data.publicUrl);
    } catch (error: any) {
      alert(error.message || "Error uploading image");
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || !price) return alert("Title and Price are required!");

    setSaving(true);
    const payload = {
      title,
      price: parseFloat(price),
      category,
      description,
      image_url: imageUrl,
    };

    if (editingItem) {
      const { error } = await supabase
        .from("menu_items")
        .update(payload)
        .eq("id", editingItem.id);

      if (error) alert(error.message);
    } else {
      const { error } = await supabase.from("menu_items").insert([payload]);
      if (error) alert(error.message);
    }

    setSaving(false);
    setIsModalOpen(false);
    fetchMenuItems();
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this menu item?")) return;

    const { error } = await supabase.from("menu_items").delete().eq("id", id);
    if (!error) {
      setItems((prev) => prev.filter((item) => item.id !== id));
    } else {
      alert(error.message);
    }
  };

  return (
    <div className="min-h-screen bg-[#030406] text-white p-4 sm:p-6 font-sans">
      <div className="max-w-5xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-6 pb-4 border-b border-neutral-800">
          <div>
            <h1 className="text-xl sm:text-2xl font-black uppercase text-amber-500 tracking-wider">
              Admin Menu Manager
            </h1>
            <p className="text-xs text-neutral-400">Add, edit, or delete items on your menu</p>
          </div>
          <button
            onClick={() => handleOpenModal()}
            className="bg-amber-500 hover:bg-amber-400 text-black px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all shadow-[0_0_12px_rgba(245,158,11,0.3)]"
          >
            + Add Item
          </button>
        </div>

        {/* 2-Column Grid Layout */}
        {loading ? (
          <div className="text-center py-12 text-amber-500/70 text-xs font-black uppercase tracking-widest animate-pulse">
            Loading Menu Items...
          </div>
        ) : items.length === 0 ? (
          <div className="text-center py-12 bg-[#0b0c12] border border-neutral-800 rounded-2xl text-neutral-500 text-xs font-bold uppercase tracking-widest">
            No Menu Items Found
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {items.map((item) => (
              <div
                key={item.id}
                className="bg-[#0b0c12]/90 border border-neutral-800 p-3 rounded-2xl flex items-center gap-3 shadow-lg hover:border-amber-500/30 transition-all"
              >
                {item.image_url ? (
                  <img
                    src={item.image_url}
                    alt={item.title}
                    className="w-16 h-16 rounded-xl object-cover border border-neutral-800 shrink-0"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-xl bg-[#12141e] border border-neutral-800 flex items-center justify-center text-xl shrink-0">
                    🍽️
                  </div>
                )}

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1">
                    <h3 className="font-bold text-xs text-white truncate">{item.title}</h3>
                    <span className="text-[9px] font-black uppercase bg-amber-500/10 text-amber-400 px-2 py-0.5 rounded-md shrink-0">
                      {item.category}
                    </span>
                  </div>
                  {item.description && (
                    <p className="text-neutral-400 text-[10px] truncate mt-0.5">
                      {item.description}
                    </p>
                  )}
                  <p className="font-black text-amber-400 text-xs font-mono mt-1">
                    ₦{(item.price || 0).toLocaleString()}
                  </p>
                </div>

                <div className="flex flex-col gap-1.5 shrink-0">
                  <button
                    onClick={() => handleOpenModal(item)}
                    className="bg-neutral-800 hover:bg-neutral-700 text-amber-400 px-2.5 py-1 rounded-lg text-[10px] font-black uppercase"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => handleDelete(item.id)}
                    className="bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30 px-2.5 py-1 rounded-lg text-[10px] font-black uppercase"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add/Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#0b0c12] border border-neutral-800 w-full max-w-md rounded-2xl p-5 shadow-2xl relative">
            <h2 className="text-base font-black uppercase tracking-wider text-amber-500 mb-4">
              {editingItem ? "Edit Menu Item" : "Add New Item"}
            </h2>

            <form onSubmit={handleSave} className="space-y-3">
              <div>
                <label className="text-[10px] font-black uppercase text-neutral-400 block mb-1">
                  Title
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full bg-[#12141e] border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-500/50"
                  placeholder="Item name"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-black uppercase text-neutral-400 block mb-1">
                    Price (₦)
                  </label>
                  <input
                    type="number"
                    required
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    className="w-full bg-[#12141e] border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-500/50"
                    placeholder="1500"
                  />
                </div>

                <div>
                  <label className="text-[10px] font-black uppercase text-neutral-400 block mb-1">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full bg-[#12141e] border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-500/50"
                  >
                    <option value="Restaurant">Restaurant</option>
                    <option value="Bar">Bar</option>
                    <option value="Hotel">Hotel</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-[10px] font-black uppercase text-neutral-400 block mb-1">
                  Description
                </label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full bg-[#12141e] border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-500/50 resize-none h-16"
                  placeholder="Optional description..."
                />
              </div>

              <div>
                <label className="text-[10px] font-black uppercase text-neutral-400 block mb-1">
                  Image Upload
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="w-full text-xs text-neutral-400 file:mr-2 file:py-1 file:px-3 file:rounded-xl file:border-0 file:text-[10px] file:font-black file:uppercase file:bg-amber-500 file:text-black"
                />
                {uploading && (
                  <p className="text-[10px] text-amber-500 mt-1 animate-pulse">
                    Uploading image...
                  </p>
                )}
                {imageUrl && (
                  <img
                    src={imageUrl}
                    alt="Preview"
                    className="w-16 h-16 object-cover rounded-xl mt-2 border border-neutral-800"
                  />
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-neutral-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="bg-neutral-800 text-neutral-400 px-3.5 py-1.5 rounded-xl text-xs font-black uppercase"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || uploading}
                  className="bg-amber-500 hover:bg-amber-400 text-black px-4 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider"
                >
                  {saving ? "Saving..." : "Save Item"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
