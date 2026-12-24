const img = (id: string, w = 600) =>
  `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=70`;

export type CuisineId =
  | "all"
  | "biryani"
  | "pizza"
  | "burgers"
  | "south-indian"
  | "healthy"
  | "sushi"
  | "desserts";

export const CUISINES: { id: CuisineId; label: string }[] = [
  { id: "all", label: "All" },
  { id: "biryani", label: "Biryani" },
  { id: "pizza", label: "Pizza" },
  { id: "burgers", label: "Burgers" },
  { id: "south-indian", label: "South Indian" },
  { id: "healthy", label: "Healthy" },
  { id: "sushi", label: "Sushi" },
  { id: "desserts", label: "Desserts" },
];

export type Dish = {
  id: string;
  restaurantId: string;
  name: string;
  description: string;
  price: number;
  veg: boolean;
  bestseller?: boolean;
  allergens?: string[];
  image: string;
};

export type Restaurant = {
  id: string;
  name: string;
  cuisineLabel: string;
  tags: CuisineId[];
  rating: number;
  ratingCount: string;
  etaMins: number;
  distanceKm: number;
  priceForTwo: number;
  offer?: string;
  pureVeg?: boolean;
  image: string;
  area: string;
};

export const RESTAURANTS: Restaurant[] = [
  {
    id: "R001",
    name: "Meghana Foods",
    cuisineLabel: "Biryani, Andhra, North Indian",
    tags: ["biryani"],
    rating: 4.6,
    ratingCount: "42k",
    etaMins: 28,
    distanceKm: 2.4,
    priceForTwo: 500,
    offer: "20% off up to ₹100",
    image: img("1563379091339-03b21ab4a4f8"),
    area: "Indiranagar",
  },
  {
    id: "R002",
    name: "Brick Oven Co.",
    cuisineLabel: "Pizza, Italian",
    tags: ["pizza"],
    rating: 4.4,
    ratingCount: "18k",
    etaMins: 34,
    distanceKm: 3.1,
    priceForTwo: 700,
    offer: "Free garlic bread",
    image: img("1565299624946-b28f40a0ae38"),
    area: "Domlur",
  },
  {
    id: "R003",
    name: "Stack & Smash",
    cuisineLabel: "Burgers, American",
    tags: ["burgers"],
    rating: 4.3,
    ratingCount: "9.2k",
    etaMins: 22,
    distanceKm: 1.6,
    priceForTwo: 450,
    image: img("1568901346375-23c9450c58cd"),
    area: "HAL 2nd Stage",
  },
  {
    id: "R004",
    name: "Udupi Grand",
    cuisineLabel: "South Indian, Tiffin",
    tags: ["south-indian"],
    rating: 4.7,
    ratingCount: "27k",
    etaMins: 18,
    distanceKm: 1.1,
    priceForTwo: 250,
    pureVeg: true,
    offer: "Flat ₹50 off",
    image: img("1589301760014-d929f3979dbc"),
    area: "CMH Road",
  },
  {
    id: "R005",
    name: "Green Theory Bowls",
    cuisineLabel: "Healthy, Salads, Bowls",
    tags: ["healthy"],
    rating: 4.5,
    ratingCount: "6.1k",
    etaMins: 25,
    distanceKm: 2.0,
    priceForTwo: 600,
    pureVeg: true,
    image: img("1546069901-ba9599a7e63c"),
    area: "Indiranagar",
  },
  {
    id: "R006",
    name: "Kōen Sushi Bar",
    cuisineLabel: "Japanese, Sushi",
    tags: ["sushi"],
    rating: 4.2,
    ratingCount: "3.4k",
    etaMins: 41,
    distanceKm: 4.8,
    priceForTwo: 1400,
    image: img("1579871494447-9811cf80d66c"),
    area: "Koramangala",
  },
];

export const DISHES: Dish[] = [
  {
    id: "D0001",
    restaurantId: "R001",
    name: "Andhra Chicken Biryani",
    description: "Fiery Guntur chilli masala, long-grain basmati, boiled egg.",
    price: 349,
    veg: false,
    bestseller: true,
    image: img("1563379091339-03b21ab4a4f8", 400),
  },
  {
    id: "D0002",
    restaurantId: "R001",
    name: "Paneer Butter Masala",
    description: "Silky tomato-cashew gravy with charred cottage cheese.",
    price: 289,
    veg: true,
    allergens: ["Dairy", "Tree nuts"],
    image: img("1631515243349-e0cb75fb8d3a", 400),
  },
  {
    id: "D0003",
    restaurantId: "R001",
    name: "Mutton Boneless Biryani",
    description: "Slow-dum tender mutton, mint, fried onions, raita on side.",
    price: 449,
    veg: false,
    image: img("1585937421612-70a008356fbe", 400),
  },
  {
    id: "D0004",
    restaurantId: "R001",
    name: "Crispy Samosa (2 pc)",
    description: "Spiced potato and peas, tamarind chutney.",
    price: 89,
    veg: true,
    image: img("1601050690597-df0568f70950", 400),
  },
  {
    id: "D0011",
    restaurantId: "R002",
    name: "Margherita Napoletana",
    description: "San Marzano tomato, fior di latte, basil, olive oil.",
    price: 399,
    veg: true,
    bestseller: true,
    allergens: ["Dairy", "Gluten"],
    image: img("1565299624946-b28f40a0ae38", 400),
  },
  {
    id: "D0012",
    restaurantId: "R002",
    name: "Spicy Pepperoni",
    description: "Cured pepperoni, chilli honey, mozzarella.",
    price: 499,
    veg: false,
    allergens: ["Dairy", "Gluten"],
    image: img("1504674900247-0877df9cc836", 400),
  },
  {
    id: "D0021",
    restaurantId: "R003",
    name: "Double Smash Burger",
    description: "Two seared patties, cheddar, pickles, house sauce.",
    price: 329,
    veg: false,
    bestseller: true,
    allergens: ["Dairy", "Gluten", "Egg"],
    image: img("1568901346375-23c9450c58cd", 400),
  },
  {
    id: "D0022",
    restaurantId: "R003",
    name: "Crispy Paneer Burger",
    description: "Panko-fried paneer, chipotle mayo, slaw.",
    price: 259,
    veg: true,
    allergens: ["Dairy", "Gluten"],
    image: img("1606491956689-2ea866880c84", 400),
  },
  {
    id: "D0031",
    restaurantId: "R004",
    name: "Ghee Masala Dosa",
    description: "Crisp golden dosa, potato palya, coconut chutney.",
    price: 129,
    veg: true,
    bestseller: true,
    allergens: ["Dairy"],
    image: img("1589301760014-d929f3979dbc", 400),
  },
  {
    id: "D0032",
    restaurantId: "R004",
    name: "Veg Fried Rice",
    description: "Wok-tossed rice with seasonal vegetables.",
    price: 159,
    veg: true,
    image: img("1512058564366-18510be2db19", 400),
  },
  {
    id: "D0041",
    restaurantId: "R005",
    name: "Mediterranean Power Bowl",
    description: "Quinoa, falafel, hummus, pickled onion, tahini.",
    price: 379,
    veg: true,
    bestseller: true,
    allergens: ["Sesame"],
    image: img("1546069901-ba9599a7e63c", 400),
  },
  {
    id: "D0051",
    restaurantId: "R006",
    name: "Salmon Nigiri Platter",
    description: "Eight pieces of Norwegian salmon over seasoned rice.",
    price: 899,
    veg: false,
    bestseller: true,
    allergens: ["Fish", "Soy"],
    image: img("1579871494447-9811cf80d66c", 400),
  },
];

export type BagLine = { dish: Dish; qty: number };

export const INITIAL_BAG: BagLine[] = [
  { dish: DISHES[0]!, qty: 2 },
  { dish: DISHES[1]!, qty: 1 },
  { dish: DISHES[3]!, qty: 2 },
];

export const HIGH_VALUE_THRESHOLD = 1000;
export const DELIVERY_FEE = 39;
export const PLATFORM_FEE = 10;

export const formatINR = (n: number) =>
  `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

export function bagTotals(lines: BagLine[]) {
  const itemTotal = lines.reduce((s, l) => s + l.dish.price * l.qty, 0);
  const taxes = Math.round(itemTotal * 0.05);
  const delivery = itemTotal > 0 ? DELIVERY_FEE : 0;
  const platform = itemTotal > 0 ? PLATFORM_FEE : 0;
  return {
    itemTotal,
    taxes,
    delivery,
    platform,
    grand: itemTotal + taxes + delivery + platform,
    count: lines.reduce((s, l) => s + l.qty, 0),
  };
}

export const USER = {
  name: "Aarav Mehta",
  email: "aarav.mehta@example.com",
  phone: "+91 98765 43210",
  address: {
    label: "Home",
    line: "Flat 4B, Sunrise Residency, 12th Main, Indiranagar",
    city: "Bengaluru 560038",
  },
};
