import { notFound } from "next/navigation";
import ShapeGallery from "@/components/jarvis/ShapeGallery";
import { jarvisEnabled } from "@/lib/flags";

/** The shape language's example objects in the 3D viewer. Behind the same master switch as /ask. */
export default function ShapeGalleryPage() {
  if (!jarvisEnabled()) notFound();
  return <ShapeGallery />;
}
