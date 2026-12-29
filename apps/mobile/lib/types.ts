/** What the Rivbend API sends the app. The server side is apps/web/lib/server/businesses.ts. */
import type { AppointmentStatus, BusinessCategory, ScheduleInput } from "@rivbend/shared";

export interface Membership {
  tenantId: string;
  role: "owner" | "staff";
  staffId: string | null;
}
export interface Me {
  fullName: string;
  email: string;
  phone: string | null;
  usesApple: boolean;
  membership: Membership | null;
}
export interface BusinessProfile {
  businessName: string;
  slug: string;
  category: BusinessCategory;
  primaryColor: string;
  phone: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  timezone: string;
  cancellationWindowHours: number;
}
export interface PublicBusiness extends BusinessProfile {
  bookingOpen: boolean;
  takesPayments: boolean;
  depositRequired: boolean;
  services: { id: string; name: string; description: string | null; priceCents: number; depositCents: number | null; durationMins: number; staff: { id: string; priceCents: number; durationMins: number }[] }[];
  staff: { id: string; displayName: string; title: string | null; bio: string | null; avatarUrl: string | null }[];
}
export interface SlotDay {
  date: string;
  slots: { start: string; time: string }[];
}
export interface MyBooking {
  id: string;
  businessName: string;
  slug: string;
  timezone: string;
  staffName: string;
  serviceName: string;
  start: string;
  priceCents: number;
  paidCents: number;
  status: AppointmentStatus;
  manageToken: string;
}
export interface OwnerService {
  id: string;
  name: string;
  description: string | null;
  priceCents: number;
  depositCents: number | null;
  durationMins: number;
  bufferAfterMins: number;
  isActive: boolean;
  sortOrder: number;
}
export interface OwnerStaff {
  id: string;
  displayName: string;
  title: string | null;
  bio: string | null;
  avatarUrl: string | null;
  isActive: boolean;
  sortOrder: number;
  shifts: ScheduleInput[];
  offers: { serviceId: string; customPriceCents: number | null; customDurationMins: number | null }[];
}
export interface Dashboard {
  role: "owner" | "staff";
  business: BusinessProfile & { bookingOpen: boolean };
  services: OwnerService[];
  staff: OwnerStaff[];
  timeOff: { id: string; staffId: string | null; start: string; end: string; reason: string | null }[];
}
export interface OwnerAppointment {
  id: string;
  staffId: string;
  staffName: string;
  serviceName: string;
  customerName: string;
  customerEmail: string | null;
  customerPhone: string | null;
  start: string;
  end: string;
  priceCents: number;
  paidCents: number;
  refundedCents: number;
  status: AppointmentStatus;
  notes: string | null;
}
