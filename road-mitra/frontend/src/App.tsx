import React from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { HomePage } from "./pages/HomePage";
import { DashboardPage } from "./pages/DashboardPage";
import { SearchPage } from "./pages/SearchPage";
import { NearbyStopsPage } from "./pages/NearbyStopsPage";
import { TrackingPage } from "./pages/TrackingPage";
import { RouteDetailsPage } from "./pages/RouteDetailsPage";
import { AdminPage } from "./pages/AdminPage";
import { AboutPage } from "./pages/AboutPage";
import { VizagPage } from "./pages/VizagPage";
import { DuvvadaPage } from "./pages/DuvvadaPage";

export default function App() {
  return (
    <BrowserRouter>
      <Layout>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/nearby" element={<NearbyStopsPage />} />
          <Route path="/tracking" element={<TrackingPage />} />
          <Route path="/routes" element={<RouteDetailsPage />} />
          <Route path="/vizag" element={<VizagPage />} />
          <Route path="/duvvada" element={<DuvvadaPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="*" element={<HomePage />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  );
}
