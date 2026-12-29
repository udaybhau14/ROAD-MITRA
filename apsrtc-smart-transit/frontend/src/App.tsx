import React from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { Layout } from "./components/layout/Layout";
import { HomePage } from "./pages/HomePage";
import { JourneyPlannerPage } from "./pages/JourneyPlannerPage";
import { LiveTrackingPage } from "./pages/LiveTrackingPage";
import { TimetablePage } from "./pages/TimetablePage";
import { NearbyStopsPage } from "./pages/NearbyStopsPage";
import { AssistantPage } from "./pages/AssistantPage";
import { AboutHelpPage } from "./pages/AboutHelpPage";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter basename={import.meta.env.BASE_URL}>
        <Layout>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/plan" element={<JourneyPlannerPage />} />
            <Route path="/tracking" element={<LiveTrackingPage />} />
            <Route path="/timetable" element={<TimetablePage />} />
            <Route path="/nearby" element={<NearbyStopsPage />} />
            <Route path="/assistant" element={<AssistantPage />} />
            <Route path="/about" element={<AboutHelpPage />} />
            <Route path="*" element={<HomePage />} />
          </Routes>
        </Layout>
        <Toaster richColors position="top-right" />
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;
