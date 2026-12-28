import { Navigate } from "react-router-dom";
import { unknownRouteFallback } from "@/lib/products";

export default function NotFound() {
  return <Navigate to={unknownRouteFallback} replace />;
}
