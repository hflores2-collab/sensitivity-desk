import { Routes, Route } from "react-router-dom";
import AppShell from "@/components/AppShell";
import Queue from "@/pages/Queue";
import NewRequest from "@/pages/NewRequest";
import RequestDetail from "@/pages/RequestDetail";
import GuidanceLibrary from "@/pages/GuidanceLibrary";

// One <Route> per page in src/pages; BrowserRouter already wraps this in main.tsx.
export default function App() {
  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<Queue />} />
        <Route path="/requests/new" element={<NewRequest />} />
        <Route path="/requests/:id" element={<RequestDetail />} />
        <Route path="/guidance" element={<GuidanceLibrary />} />
        <Route path="*" element={<Queue />} />
      </Routes>
    </AppShell>
  );
}
