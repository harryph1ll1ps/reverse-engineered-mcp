// Turns a raw Algolia hit (~70 fields) into the Listing the rest of the code and the model see.

export type Listing = {
  id: string;
  url: string;
  title: string;
  price: number; // USD
  size: string;
  category: string; // e.g. "outerwear.heavy_coats"
  condition: string;
  department: string;
  designers: string[];
  color: string | null;
  location: string;
  seller: string;
  listedAt: string;
  priceDrops: number[]; // earlier asking prices, highest first
  photo: string | null;
};

export function toListing(hit: Record<string, any>): Listing {
  const id = String(hit.id ?? hit.objectID);
  return {
    id,
    url: `https://www.grailed.com/listings/${id}`,
    title: hit.title,
    price: hit.price,
    size: hit.size,
    category: hit.category_path,
    condition: hit.condition,
    department: hit.department,
    designers: (hit.designers ?? []).map((d: { name: string }) => d.name),
    color: hit.color ?? null,
    location: hit.location,
    seller: hit.user?.username,
    listedAt: hit.created_at,
    priceDrops: hit.price_drops ?? [],
    photo: hit.cover_photo?.url ?? null,
  };
}