const { z } = require("zod");

const VEHICLE_TYPES = ["Truck", "Van", "Bus", "Car", "Trailer"];
const FUEL_TYPES = ["Diesel", "Petrol", "Electric", "Hybrid", "CNG"];
const VEHICLE_STATUSES = ["Available", "On Trip", "Maintenance", "Inactive"];
const DRIVER_STATUSES = ["Available", "On Trip", "Off Duty"];
const TRIP_STATUSES = ["Scheduled", "In Progress", "Completed", "Cancelled"];
const MAINTENANCE_STATUSES = ["Scheduled", "In Progress", "Completed"];
const MAINTENANCE_TYPES = [
  "Preventive Service",
  "Oil Change",
  "Brake Service",
  "Tire Replacement",
  "Engine Repair",
  "Inspection",
  "Electrical",
  "Other",
];

const optionalDateString = z
  .union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD date format"), z.literal(""), z.null()])
  .optional()
  .transform((v) => (v === "" ? null : v));

const vehicleCreateSchema = z.object({
  registrationNumber: z
    .string()
    .trim()
    .min(3, "Registration number must be at least 3 characters")
    .max(32, "Registration number is too long")
    .regex(/^[A-Za-z0-9-]+$/, "Use alphanumeric characters and hyphens only"),
  name: z.string().trim().min(2, "Vehicle name is required").max(120),
  manufacturer: z.string().trim().min(2, "Manufacturer is required").max(80),
  model: z.string().trim().min(1, "Model is required").max(80),
  vehicleType: z.enum(VEHICLE_TYPES),
  manufacturingYear: z.coerce
    .number()
    .int()
    .min(1990, "Year must be 1990 or later")
    .max(new Date().getFullYear() + 1, "Invalid manufacturing year"),
  fuelType: z.enum(FUEL_TYPES),
  capacity: z.string().trim().min(1, "Capacity is required").max(64),
  currentOdometerKm: z.coerce.number().min(0, "Odometer cannot be negative").default(0),
  status: z.enum(VEHICLE_STATUSES).default("Available"),
  lastServiceDate: optionalDateString,
  nextServiceDate: optionalDateString,
  assignedDriverId: z
    .union([z.coerce.number().int().positive(), z.literal(""), z.null()])
    .optional()
    .transform((v) => (v === "" ? null : v)),
});

const vehicleUpdateSchema = vehicleCreateSchema.partial();

const driverCreateSchema = z.object({
  name: z.string().trim().min(2, "Driver name is required").max(120),
  phone: z
    .string()
    .trim()
    .min(7, "Valid phone number is required")
    .max(32)
    .regex(/^[+0-9\s()-]+$/, "Phone contains invalid characters"),
  email: z
    .union([z.string().trim().email("Invalid email format"), z.literal(""), z.null()])
    .optional()
    .transform((v) => (v === "" ? null : v)),
  licenseNumber: z
    .string()
    .trim()
    .min(4, "License number is required")
    .max(64),
  licenseExpiry: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "License expiry must be YYYY-MM-DD"),
  experienceYears: z.coerce
    .number()
    .int()
    .min(0, "Experience cannot be negative")
    .max(60)
    .default(0),
  status: z.enum(DRIVER_STATUSES).default("Available"),
});

const driverUpdateSchema = driverCreateSchema.partial();

const tripCreateSchema = z
  .object({
    vehicleId: z.coerce.number().int().positive("Select a vehicle"),
    driverId: z.coerce.number().int().positive("Select a driver"),
    source: z.string().trim().min(2, "Origin is required").max(160),
    destination: z.string().trim().min(2, "Destination is required").max(160),
    scheduledDeparture: z.string().min(1, "Scheduled departure is required"),
    scheduledArrival: z.string().min(1, "Scheduled arrival is required"),
    estimatedDistanceKm: z.coerce.number().positive().optional().nullable(),
    status: z.enum(["Scheduled", "In Progress"]).default("Scheduled"),
    notes: z.string().max(1000).optional().default(""),
  })
  .refine(
    (data) =>
      new Date(data.scheduledArrival).getTime() >
      new Date(data.scheduledDeparture).getTime(),
    {
      message: "Scheduled arrival must be after scheduled departure",
      path: ["scheduledArrival"],
    }
  );

const tripUpdateSchema = z.object({
  vehicleId: z.coerce.number().int().positive().optional(),
  driverId: z.coerce.number().int().positive().optional(),
  source: z.string().trim().min(2).max(160).optional(),
  destination: z.string().trim().min(2).max(160).optional(),
  scheduledDeparture: z.string().min(1).optional(),
  scheduledArrival: z.string().min(1).optional(),
  estimatedDistanceKm: z.coerce.number().positive().optional().nullable(),
  notes: z.string().max(1000).optional(),
});

const tripStatusSchema = z.object({
  status: z.enum(TRIP_STATUSES),
  actualDistanceKm: z.coerce.number().min(0).optional().nullable(),
  actualDurationMin: z.coerce.number().int().min(0).optional().nullable(),
});

const maintenanceCreateSchema = z.object({
  vehicleId: z.coerce.number().int().positive("Select a vehicle"),
  maintenanceType: z.enum(MAINTENANCE_TYPES),
  serviceDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Service date must be YYYY-MM-DD"),
  nextServiceDate: optionalDateString,
  odometerAtServiceKm: z
    .union([z.coerce.number().min(0), z.literal(""), z.null()])
    .optional()
    .transform((v) => (v === "" ? null : v)),
  cost: z.coerce.number().min(0, "Cost cannot be negative").default(0),
  vendor: z.string().trim().max(120).optional().default(""),
  status: z.enum(MAINTENANCE_STATUSES).default("Completed"),
  description: z.string().trim().min(3, "Description is required").max(1000),
});

const maintenanceUpdateSchema = maintenanceCreateSchema.partial();

const simulationToggleSchema = z.object({
  running: z.boolean(),
});

const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(1, "Enter your password"),
});

const adminCreateUserSchema = z.object({
  name: z.string().trim().min(2, "Enter full name").max(120),
  email: z.string().trim().toLowerCase().email("Enter a valid email address").max(160),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128),
  role: z.enum(["operator", "admin"]).default("operator"),
});

const INQUIRY_INTERESTS = [
  "Fleet Management Services",
  "Platform Access",
  "Product Demonstration",
  "General Inquiry",
];

function normalizeInterest(val) {
  if (typeof val !== "string") return val;
  const trimmed = val.trim().toLowerCase();
  const match = INQUIRY_INTERESTS.find((item) => item.toLowerCase() === trimmed);
  return match || val.trim();
}

const INQUIRY_STATUSES = ["Pending", "Reviewed", "Approved", "Archived"];

function sanitizeText(val) {
  if (typeof val !== "string") return "";
  return val
    .replace(/[<>]/g, "")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .trim();
}

const inquiryCreateSchema = z.object({
  fullName: z
    .string()
    .transform(sanitizeText)
    .refine((v) => v.length >= 2, "Enter your full name")
    .refine((v) => v.length <= 120, "Full name is too long"),
  workEmail: z
    .string()
    .trim()
    .toLowerCase()
    .email("Enter a valid work email address")
    .max(160),
  company: z
    .union([z.string().transform(sanitizeText), z.literal(""), z.null()])
    .optional()
    .transform((v) => (v ? v.slice(0, 160) : null)),
  phone: z
    .union([z.string().transform(sanitizeText), z.literal(""), z.null()])
    .optional()
    .refine(
      (v) => !v || /^[+0-9\s()-]{6,32}$/.test(v),
      "Enter a valid phone number"
    )
    .transform((v) => (v ? v.slice(0, 40) : null)),
  interest: z.preprocess(
    normalizeInterest,
    z.enum(INQUIRY_INTERESTS, {
      error: "Select a request type",
    })
  ),
  message: z
    .union([z.string().transform(sanitizeText), z.literal(""), z.null()])
    .optional()
    .transform((v) => (v ? v.slice(0, 2000) : null)),
});

const inquiryStatusSchema = z.object({
  status: z.enum(INQUIRY_STATUSES),
});

module.exports = {
  VEHICLE_TYPES,
  FUEL_TYPES,
  VEHICLE_STATUSES,
  DRIVER_STATUSES,
  TRIP_STATUSES,
  MAINTENANCE_STATUSES,
  MAINTENANCE_TYPES,
  INQUIRY_INTERESTS,
  INQUIRY_STATUSES,
  vehicleCreateSchema,
  vehicleUpdateSchema,
  driverCreateSchema,
  driverUpdateSchema,
  tripCreateSchema,
  tripUpdateSchema,
  tripStatusSchema,
  maintenanceCreateSchema,
  maintenanceUpdateSchema,
  simulationToggleSchema,
  loginSchema,
  adminCreateUserSchema,
  inquiryCreateSchema,
  inquiryStatusSchema,
};
