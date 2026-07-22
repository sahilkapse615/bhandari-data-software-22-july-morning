import { SalesPerson, AppUser } from "./types";

export const SEED_SALES_PERSONS: Omit<SalesPerson, "id">[] = [
  { name: "Aman Nandpure", status: "active" },
  { name: "Sachin Bhortade", status: "active" },
  { name: "Vijay Potekrao", status: "active" },
  { name: "Dr Deepak Javate", status: "active" },
  { name: "Gajanan Ullemate", status: "active" },
  { name: "Riya Bijrai", status: "active" },
  { name: "Dhyaneshwar Deshmukh", status: "active" }
];

export const FIXED_USERS: AppUser[] = [
  { username: "sumit", pass: "9975", role: "Owner" },
  { username: "riya", pass: "7572", role: "Administrator" },
  { username: "mahesh", pass: "1275", role: "Executive" },
  { username: "vishal", pass: "9980", role: "Staff" }
];

export const PANEL_BRANDS = [
  { name: "Waaree", capacities: ["580 W", "615 W", "545 W", "550 W"] },
  { name: "Adani", capacities: ["620 W", "610 W", "615 W", "443 W", "550 W"] },
  { name: "TATA", capacities: ["580 W", "560 W"] },
  { name: "Vikram", capacities: ["580 W", "560 W"] },
  { name: "Novasys", capacities: ["620 W", "610 W", "615 W", "443 W", "550 W"] },
  { name: "Goldi", capacities: ["620 W", "610 W", "615 W", "443 W", "550 W"] }
];

export const INVERTER_BRANDS = ["Polycab", "Havells", "Growatt", "Solis", "Delta", "Microtek"];
export const INVERTER_CAPACITIES = ["2 kW", "3 kW", "5 kW", "10 kW", "15 kW", "20 kW"];
export const SYSTEM_SIZES = ["2 kW", "3 kW", "5 kW", "10 kW"];
