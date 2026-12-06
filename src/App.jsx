import { useCallback, useEffect, useState } from "react";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
} from "chart.js";
import { Line } from "react-chartjs-2";

import "./App.css";
import DeviceManager from "./DeviceManager";

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend
);

// Bisa diganti lewat .env: VITE_API_URL=http://192.168.1.10:8000
const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:8000";
const REFRESH_MS = 5000;

const num = (value, digits = 2) =>
  value === null || value === undefined ? "0" : Number(value).toFixed(digits);


// ============================================================
// KOMPONEN
// ============================================================

function MetricCard({ title, value, unit }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md">
      <p className="text-sm font-medium text-slate-500">{title}</p>

      <div className="mt-2 flex items-baseline gap-2">
        <span className="text-3xl font-bold text-slate-800">{value}</span>
        <span className="text-sm text-slate-500">{unit}</span>
      </div>
    </div>
  );
}


function RelayCard({ device, busy, onSet }) {
  const commandOn = device.relay_command === "on";
  const known = device.relay_state === "on" || device.relay_state === "off";
  const stateOn = device.relay_state === "on";

  // Perintah sudah dikirim tetapi ESP32 belum melaporkan status yang sama
  const pending = device.online && known && device.relay_command !== device.relay_state;

  let message = "Sesuai perintah terakhir.";

  if (!device.online) {
    message =
      "Perangkat offline. Perintah akan dijalankan saat perangkat tersambung kembali.";
  } else if (!known) {
    message = "Menunggu laporan status dari perangkat.";
  } else if (pending) {
    message = `Menunggu perangkat menjalankan perintah ${device.relay_command.toUpperCase()}...`;
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-sm font-medium text-slate-500">Relay</p>

      <div className="mt-2 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <span
              className={`h-3.5 w-3.5 rounded-full ${
                known && stateOn ? "bg-green-500" : "bg-slate-300"
              }`}
            />
            <span className="text-3xl font-bold text-slate-800">
              {known ? (stateOn ? "ON" : "OFF") : "-"}
            </span>
          </div>

          <p className="mt-1 text-xs text-slate-500">{message}</p>
        </div>

        <button
          disabled={busy}
          onClick={() => onSet(commandOn ? "off" : "on")}
          className={`rounded-lg px-6 py-3 text-sm font-semibold text-white transition disabled:opacity-50 ${
            commandOn
              ? "bg-red-500 hover:bg-red-600"
              : "bg-green-600 hover:bg-green-700"
          }`}
        >
          {commandOn ? "Matikan" : "Nyalakan"}
        </button>
      </div>
    </div>
  );
}


// ============================================================
// APP
// ============================================================

function App() {
  const [devices, setDevices] = useState([]);
  const [devicesLoaded, setDevicesLoaded] = useState(false);
  const [deviceId, setDeviceId] = useState(null);

  const [latest, setLatest] = useState(null);
  const [history, setHistory] = useState([]);
  const [summary, setSummary] = useState(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [relayBusy, setRelayBusy] = useState(false);
  const [showManager, setShowManager] = useState(false);

  const device = devices.find((d) => d.device_id === deviceId) ?? null;


  // =========================
  // DAFTAR PERANGKAT
  // =========================
  const loadDevices = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/api/devices`);

      if (!res.ok) throw new Error("Gagal mengambil daftar perangkat");

      const result = await res.json();
      const list = result.data || [];

      setDevices(list);

      // Pertahankan pilihan; jika perangkat terpilih sudah dihapus, pilih yang pertama
      setDeviceId((prev) =>
        prev && list.some((d) => d.device_id === prev)
          ? prev
          : list[0]?.device_id ?? null
      );

      setError(null);
    } catch (err) {
      console.error(err);
      setError(err.message);
    } finally {
      setDevicesLoaded(true);
    }
  }, []);

  useEffect(() => {
    loadDevices();

    const interval = setInterval(loadDevices, REFRESH_MS);

    return () => clearInterval(interval);
  }, [loadDevices]);


  // =========================
  // DATA PENGUKURAN (per perangkat)
  // =========================
  useEffect(() => {
    setLatest(null);
    setHistory([]);
    setSummary(null);

    if (!deviceId) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    const base = `${API_URL}/api/smartplug/${encodeURIComponent(deviceId)}`;

    const load = async (first) => {
      try {
        if (first) setLoading(true);

        const [latestRes, historyRes, summaryRes] = await Promise.all([
          fetch(`${base}/latest`),
          fetch(`${base}/history?limit=50`),
          fetch(`${base}/summary`),
        ]);

        if (!latestRes.ok || !historyRes.ok || !summaryRes.ok) {
          throw new Error("Gagal mengambil data dari API");
        }

        const [latestData, historyData, summaryData] = await Promise.all([
          latestRes.json(),
          historyRes.json(),
          summaryRes.json(),
        ]);

        // Abaikan hasil jika perangkat sudah berganti
        if (cancelled) return;

        setLatest(latestData.data);
        setHistory(historyData.data || []);
        setSummary(summaryData.data);
        setError(null);
      } catch (err) {
        console.error(err);
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load(true);

    const interval = setInterval(() => load(false), REFRESH_MS);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [deviceId]);


  // =========================
  // KONTROL RELAY
  // =========================
  const sendRelayCommand = async (state) => {
    if (!deviceId) return;

    setRelayBusy(true);

    try {
      const res = await fetch(
        `${API_URL}/api/devices/${encodeURIComponent(deviceId)}/relay`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ state }),
        }
      );

      if (!res.ok) throw new Error("Gagal mengirim perintah relay");

      await loadDevices();
      setError(null);
    } catch (err) {
      console.error(err);
      setError(err.message);
    } finally {
      setRelayBusy(false);
    }
  };


  // =========================
  // CHART
  // =========================
  const ordered = [...history].reverse();

  const chartData = {
    labels: ordered.map((item) => new Date(item.time).toLocaleTimeString()),

    datasets: [
      {
        label: "Power (W)",
        data: ordered.map((item) => item.power),
        borderWidth: 2,
        tension: 0.3,
        pointRadius: 2,
      },
    ],
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,

    plugins: {
      legend: { display: true },
    },

    scales: {
      y: {
        beginAtZero: true,
        title: { display: true, text: "Watt" },
      },
      x: {
        title: { display: true, text: "Time" },
      },
    },
  };


  // =========================
  // RENDER
  // =========================
  const online = Boolean(device?.online);

  return (
    <div className="min-h-screen bg-slate-100">

      {/* Header */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-6 py-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">

            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                AMPERE
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                Smart Plug Monitoring Dashboard
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">

              {device && (
                <div
                  className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium ${
                    online
                      ? "bg-green-50 text-green-700"
                      : "bg-slate-100 text-slate-500"
                  }`}
                >
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      online ? "animate-pulse bg-green-500" : "bg-slate-400"
                    }`}
                  />
                  {online ? "Online" : "Offline"}
                </div>
              )}

              {devices.length > 0 && (
                <select
                  value={deviceId ?? ""}
                  onChange={(e) => setDeviceId(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
                >
                  {devices.map((d) => (
                    <option key={d.device_id} value={d.device_id}>
                      {d.name && d.name !== d.device_id
                        ? `${d.name} (${d.device_id})`
                        : d.device_id}
                    </option>
                  ))}
                </select>
              )}

              <button
                onClick={() => setShowManager(true)}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700"
              >
                Kelola Perangkat
              </button>

            </div>
          </div>
        </div>
      </header>


      {/* Main */}
      <main className="mx-auto max-w-7xl px-6 py-8">

        {error && (
          <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <strong>Error:</strong> {error}
          </div>
        )}

        {!devicesLoaded ? (
          <div className="flex min-h-[300px] items-center justify-center text-sm text-slate-500">
            Loading data...
          </div>
        ) : !device ? (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center shadow-sm">
            <p className="text-slate-700">Belum ada perangkat.</p>
            <p className="mt-1 text-sm text-slate-500">
              Tambahkan perangkat, atau nyalakan ESP32 agar terdaftar otomatis.
            </p>
            <button
              onClick={() => setShowManager(true)}
              className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700"
            >
              Kelola Perangkat
            </button>
          </div>
        ) : loading && !latest ? (
          <div className="flex min-h-[300px] items-center justify-center text-sm text-slate-500">
            Loading data...
          </div>
        ) : (
          <>
            {/* Relay */}
            <section>
              <div className="mb-4">
                <h2 className="text-lg font-semibold text-slate-800">
                  Kontrol Relay
                </h2>
                <p className="text-sm text-slate-500">
                  {device.name || device.device_id}
                  {device.location ? ` · ${device.location}` : ""}
                </p>
              </div>

              <div className="max-w-xl">
                <RelayCard
                  device={device}
                  busy={relayBusy}
                  onSet={sendRelayCommand}
                />
              </div>
            </section>


            {/* Measurement Cards */}
            <section className="mt-8">
              <div className="mb-4">
                <h2 className="text-lg font-semibold text-slate-800">
                  Live Measurement
                </h2>
                <p className="text-sm text-slate-500">
                  Real-time electrical measurements from Smart Plug
                </p>
              </div>

              {!latest && (
                <p className="mb-4 text-sm text-slate-500">
                  Perangkat ini belum mengirim data.
                </p>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <MetricCard title="Voltage" value={num(latest?.voltage, 1)} unit="V" />
                <MetricCard title="Current" value={num(latest?.current, 3)} unit="A" />
                <MetricCard title="Power" value={num(latest?.power, 1)} unit="W" />
                <MetricCard title="Energy" value={num(latest?.energy, 3)} unit="kWh" />
                <MetricCard title="Frequency" value={num(latest?.frequency, 1)} unit="Hz" />
                <MetricCard title="Power Factor" value={num(latest?.power_factor, 2)} unit="" />
              </div>
            </section>


            {/* Power Chart */}
            <section className="mt-8 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="mb-6">
                <h2 className="text-lg font-semibold text-slate-800">
                  Power Consumption
                </h2>
                <p className="text-sm text-slate-500">
                  Historical power consumption
                </p>
              </div>

              <div className="h-[350px]">
                <Line data={chartData} options={chartOptions} />
              </div>
            </section>


            {/* Summary */}
            <section className="mt-8">
              <div className="mb-4">
                <h2 className="text-lg font-semibold text-slate-800">Summary</h2>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <MetricCard title="Average Power" value={num(summary?.average_power, 1)} unit="W" />
                <MetricCard title="Peak Power" value={num(summary?.peak_power, 1)} unit="W" />
                <MetricCard title="Minimum Power" value={num(summary?.minimum_power, 1)} unit="W" />
                <MetricCard title="Total Energy" value={num(summary?.total_energy, 3)} unit="kWh" />
              </div>
            </section>


            {/* Last Update */}
            <div className="mt-6 text-right text-xs text-slate-400">
              Last update:{" "}
              {latest?.time ? new Date(latest.time).toLocaleString() : "-"}
            </div>
          </>
        )}

      </main>


      {showManager && (
        <DeviceManager
          apiUrl={API_URL}
          devices={devices}
          selectedId={deviceId}
          onSelect={setDeviceId}
          onChanged={loadDevices}
          onClose={() => setShowManager(false)}
        />
      )}
    </div>
  );
}

export default App;