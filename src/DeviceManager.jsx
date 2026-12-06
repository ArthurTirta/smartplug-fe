import { useState } from "react";

async function readError(res) {
  try {
    const body = await res.json();
    const d = body.detail;

    if (typeof d === "string") return d;
    if (d && d.message) return d.message;
    if (Array.isArray(d) && d[0]?.msg) return d[0].msg;
  } catch {
    // abaikan, pakai pesan default
  }

  return `Permintaan gagal (HTTP ${res.status})`;
}

const inputClass =
  "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800 " +
  "focus:border-slate-500 focus:outline-none";

export default function DeviceManager({
  apiUrl,
  devices,
  selectedId,
  onSelect,
  onChanged,
  onClose,
}) {
  const [form, setForm] = useState({ device_id: "", name: "", location: "" });
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState({ name: "", location: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  // Jalankan aksi dengan penanganan busy + error yang seragam
  const run = async (action) => {
    setBusy(true);
    setError(null);

    try {
      await action();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const call = async (path, options) => {
    const res = await fetch(`${apiUrl}${path}`, {
      headers: { "Content-Type": "application/json" },
      ...options,
    });

    if (!res.ok) throw new Error(await readError(res));

    return res.json();
  };

  // ---------- CREATE ----------
  const handleCreate = (e) => {
    e.preventDefault();

    run(async () => {
      const newId = form.device_id.trim();

      await call("/api/devices", {
        method: "POST",
        body: JSON.stringify({
          device_id: newId,
          name: form.name,
          location: form.location,
        }),
      });

      setForm({ device_id: "", name: "", location: "" });
      await onChanged();
      onSelect(newId);
    });
  };

  // ---------- UPDATE ----------
  const startEdit = (device) => {
    setEditingId(device.device_id);
    setEditForm({
      name: device.name ?? "",
      location: device.location ?? "",
    });
  };

  const handleSave = (deviceId) => {
    run(async () => {
      await call(`/api/devices/${encodeURIComponent(deviceId)}`, {
        method: "PUT",
        body: JSON.stringify(editForm),
      });

      setEditingId(null);
      await onChanged();
    });
  };

  // ---------- DELETE ----------
  const handleDelete = (device) => {
    if (
      !window.confirm(
        `Hapus perangkat "${device.name || device.device_id}" (${device.device_id})?`
      )
    ) {
      return;
    }

    const deleteData = window.confirm(
      "Hapus juga seluruh riwayat data pengukuran perangkat ini?\n\n" +
        "OK = hapus data   |   Cancel = simpan data"
    );

    run(async () => {
      await call(
        `/api/devices/${encodeURIComponent(device.device_id)}?delete_data=${deleteData}`,
        { method: "DELETE" }
      );

      await onChanged();
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[85vh] w-full max-w-3xl overflow-y-auto rounded-xl bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="mb-4 flex items-start justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Kelola Perangkat
            </h2>
            <p className="text-sm text-slate-500">
              ID perangkat harus sama dengan <code>DEVICE_ID</code> di firmware
              ESP32.
            </p>
          </div>

          <button
            onClick={onClose}
            className="rounded-lg px-3 py-1 text-sm text-slate-500 hover:bg-slate-100"
          >
            Tutup
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {/* Tambah perangkat */}
        <form
          onSubmit={handleCreate}
          className="mb-6 grid grid-cols-1 gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-4"
        >
          <input
            className={inputClass}
            placeholder="ID (mis. SP003)"
            value={form.device_id}
            onChange={(e) => setForm({ ...form, device_id: e.target.value })}
            required
          />
          <input
            className={inputClass}
            placeholder="Nama"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          <input
            className={inputClass}
            placeholder="Lokasi"
            value={form.location}
            onChange={(e) => setForm({ ...form, location: e.target.value })}
          />
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-50"
          >
            Tambah
          </button>
        </form>

        {/* Daftar perangkat */}
        {devices.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">
            Belum ada perangkat.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3 font-medium">ID</th>
                  <th className="py-2 pr-3 font-medium">Nama</th>
                  <th className="py-2 pr-3 font-medium">Lokasi</th>
                  <th className="py-2 pr-3 font-medium">Status</th>
                  <th className="py-2 text-right font-medium">Aksi</th>
                </tr>
              </thead>

              <tbody>
                {devices.map((d) => {
                  const editing = editingId === d.device_id;

                  return (
                    <tr
                      key={d.device_id}
                      className="border-b border-slate-100 align-middle"
                    >
                      <td className="py-2 pr-3 font-mono text-slate-700">
                        {d.device_id}
                        {d.device_id === selectedId && (
                          <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-500">
                            dipilih
                          </span>
                        )}
                      </td>

                      <td className="py-2 pr-3">
                        {editing ? (
                          <input
                            className={inputClass}
                            value={editForm.name}
                            onChange={(e) =>
                              setEditForm({ ...editForm, name: e.target.value })
                            }
                          />
                        ) : (
                          d.name || "-"
                        )}
                      </td>

                      <td className="py-2 pr-3">
                        {editing ? (
                          <input
                            className={inputClass}
                            value={editForm.location}
                            onChange={(e) =>
                              setEditForm({
                                ...editForm,
                                location: e.target.value,
                              })
                            }
                          />
                        ) : (
                          d.location || "-"
                        )}
                      </td>

                      <td className="py-2 pr-3">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs ${
                            d.online ? "text-green-700" : "text-slate-500"
                          }`}
                        >
                          <span
                            className={`h-2 w-2 rounded-full ${
                              d.online ? "bg-green-500" : "bg-slate-400"
                            }`}
                          />
                          {d.online ? "Online" : "Offline"}
                        </span>
                      </td>

                      <td className="py-2 text-right whitespace-nowrap">
                        {editing ? (
                          <>
                            <button
                              disabled={busy}
                              onClick={() => handleSave(d.device_id)}
                              className="rounded-lg px-3 py-1 text-sm font-medium text-green-700 hover:bg-green-50 disabled:opacity-50"
                            >
                              Simpan
                            </button>
                            <button
                              onClick={() => setEditingId(null)}
                              className="rounded-lg px-3 py-1 text-sm text-slate-500 hover:bg-slate-100"
                            >
                              Batal
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              onClick={() => {
                                onSelect(d.device_id);
                                onClose();
                              }}
                              className="rounded-lg px-3 py-1 text-sm text-slate-700 hover:bg-slate-100"
                            >
                              Pilih
                            </button>
                            <button
                              onClick={() => startEdit(d)}
                              className="rounded-lg px-3 py-1 text-sm text-slate-700 hover:bg-slate-100"
                            >
                              Edit
                            </button>
                            <button
                              disabled={busy}
                              onClick={() => handleDelete(d)}
                              className="rounded-lg px-3 py-1 text-sm text-red-600 hover:bg-red-50 disabled:opacity-50"
                            >
                              Hapus
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
