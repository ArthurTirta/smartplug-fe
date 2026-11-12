// import { useState } from 'react'
import heroImg from './assets/hero.png'
import reactLogo from './assets/react.svg'
import viteLogo from './assets/vite.svg'
import './App.css'

import { useEffect, useState } from "react";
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

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend
);

const API_URL = "http://localhost:8000";
const DEVICE_ID = "SP002";

function App() {
  const [latest, setLatest] = useState(null);
  const [history, setHistory] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchData = async () => {
    try {
      setError(null);

      const [latestRes, historyRes, summaryRes] = await Promise.all([
        fetch(`${API_URL}/api/smartplug/${DEVICE_ID}/latest`),
        fetch(`${API_URL}/api/smartplug/${DEVICE_ID}/history?limit=50`),
        fetch(`${API_URL}/api/smartplug/${DEVICE_ID}/summary`),
      ]);

      if (!latestRes.ok || !historyRes.ok || !summaryRes.ok) {
        throw new Error("Gagal mengambil data dari API");
      }

      const latestData = await latestRes.json();
      const historyData = await historyRes.json();
      const summaryData = await summaryRes.json();

      setLatest(latestData.data);
      setHistory(historyData.data || []);
      setSummary(summaryData.data);
    } catch (err) {
      console.error(err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

useEffect(() => {

  // =========================
  // INITIAL DATA
  // =========================
  const fetchInitialData = async () => {
    try {
      setLoading(true);

      const [latestRes, historyRes, summaryRes] = await Promise.all([
        fetch(
          `${API_URL}/api/smartplug/${DEVICE_ID}/latest`
        ),

        fetch(
          `${API_URL}/api/smartplug/${DEVICE_ID}/history?limit=50`
        ),

        fetch(
          `${API_URL}/api/smartplug/${DEVICE_ID}/summary`
        ),
      ]);

      if (
        !latestRes.ok ||
        !historyRes.ok ||
        !summaryRes.ok
      ) {
        throw new Error("Gagal mengambil data dari API");
      }

      const latestData = await latestRes.json();
      const historyData = await historyRes.json();
      const summaryData = await summaryRes.json();

      console.log("INITIAL LATEST:", latestData);
      console.log("INITIAL HISTORY:", historyData);
      console.log("INITIAL SUMMARY:", summaryData);

      setLatest(latestData.data);
      setHistory(historyData.data || []);
      setSummary(summaryData.data);

      setError(null);

    } catch (err) {
      console.error(err);
      setError(err.message);

    } finally {
      setLoading(false);
    }
  };


  // =========================
  // REALTIME LATEST
  // =========================
  const fetchLatest = async () => {
    try {

      const response = await fetch(
        `${API_URL}/api/smartplug/${DEVICE_ID}/latest`
      );

      if (!response.ok) {
        throw new Error(
          "Gagal mengambil data realtime"
        );
      }

      const result = await response.json();

      console.log("REALTIME:", result.data);

      setLatest(result.data);

      setError(null);

    } catch (err) {

      console.error(
        "Realtime error:",
        err
      );

      setError(err.message);
    }
  };


  // Jalankan pertama kali
  fetchInitialData();


  // Realtime setiap 5 detik
  const interval = setInterval(
    fetchLatest,
    5000
  );


  // Cleanup
  return () => {
    clearInterval(interval);
  };

}, []);

  

  const chartData = {
    labels: [...history].reverse().map((item) =>
      new Date(item.time).toLocaleTimeString()
    ),

    datasets: [
      {
        label: "Power (W)",
        data: [...history].reverse().map((item) => item.power),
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
      legend: {
        display: true,
      },
    },

    scales: {
      y: {
        beginAtZero: true,
        title: {
          display: true,
          text: "Watt",
        },
      },

      x: {
        title: {
          display: true,
          text: "Time",
        },
      },
    },
  };

  const MetricCard = ({ title, value, unit }) => (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md">
      <p className="text-sm font-medium text-slate-500">
        {title}
      </p>

      <div className="mt-2 flex items-baseline gap-2">
        <span className="text-3xl font-bold text-slate-800">
          {value}
        </span>

        <span className="text-sm text-slate-500">
          {unit}
        </span>
      </div>
    </div>
  );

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

            <div className="flex items-center gap-3">

              <div className="flex items-center gap-2 rounded-full bg-green-50 px-4 py-2 text-sm font-medium text-green-700">
              <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-green-500" />
              Live
              </div>

              <div className="rounded-lg bg-slate-100 px-4 py-2 text-sm text-slate-600">
                {DEVICE_ID}
              </div>

            </div>

          </div>

        </div>
      </header>


      {/* Main */}
      <main className="mx-auto max-w-7xl px-6 py-8">

        {/* Error */}
        {error && (
          <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <strong>Error:</strong> {error}
          </div>
        )}


        {/* Loading */}
        {loading && !latest ? (
          <div className="flex min-h-[300px] items-center justify-center">
            <div className="text-sm text-slate-500">
              Loading data...
            </div>
          </div>
        ) : (
          <>
            {/* Measurement Cards */}
            <section>

              <div className="mb-4">
                <h2 className="text-lg font-semibold text-slate-800">
                  Live Measurement
                </h2>

                <p className="text-sm text-slate-500">
                  Real-time electrical measurements from Smart Plug
                </p>
              </div>


              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">

                <MetricCard
                  title="Voltage"
                  value={latest?.voltage ?? 0}
                  unit="V"
                />

                <MetricCard
                  title="Current"
                  value={latest?.current ?? 0}
                  unit="A"
                />

                <MetricCard
                  title="Power"
                  value={latest?.power ?? 0}
                  unit="W"
                />

                <MetricCard
                  title="Energy"
                  value={latest?.energy ?? 0}
                  unit="kWh"
                />

                <MetricCard
                  title="Frequency"
                  value={latest?.frequency ?? 0}
                  unit="Hz"
                />

                <MetricCard
                  title="Power Factor"
                  value={latest?.power_factor ?? 0}
                  unit=""
                />
                <div className="mt-4 text-right text-xs text-slate-400">
                  Last update:{" "}
                  {latest?.time
                    ? new Date(latest.time).toLocaleString()
                    : "-"
                  }
                </div>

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
                <Line
                  data={chartData}
                  options={chartOptions}
                />
              </div>

            </section>


            {/* Summary */}
            <section className="mt-8">

              <div className="mb-4">
                <h2 className="text-lg font-semibold text-slate-800">
                  Summary
                </h2>
              </div>


              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">

                <MetricCard
                  title="Average Power"
                  value={summary?.average_power ?? 0}
                  unit="W"
                />

                <MetricCard
                title="Peak Power"
                value={summary?.peak_power ?? 0}
                unit="W"
                />

                <MetricCard
                  title="Minimum Power"
                  value={summary?.minimum_power ?? 0}
                  unit="W"
                />

                <MetricCard
                  title="Total Energy"
                  value={summary?.total_energy ?? 0}
                  unit="kWh"
                />

              </div>

            </section>


            {/* Last Update */}
            <div className="mt-6 text-right text-xs text-slate-400">

              Last update:{" "}

              {latest?.time
                ? new Date(latest.time).toLocaleString()
                : "-"
              }

            </div>

          </>
        )}

      </main>

    </div>
  );
}

export default App;