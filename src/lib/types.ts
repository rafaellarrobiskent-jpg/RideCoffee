export type AccountType = "customer" | "business_owner";
export type BusinessStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "suspended"
  | "closed";
export type OwnershipTransferStatus =
  | "pending"
  | "accepted"
  | "declined"
  | "cancelled"
  | "expired";
export type MemberRole = "owner" | "manager" | "barista" | "staff";
export type InvitationStatus = "pending" | "accepted" | "revoked" | "expired";

export type OrderStatus =
  | "Pending"
  | "Accepted"
  | "Preparing"
  | "Ready for Pickup"
  | "Completed"
  | "Cancelled";

export type PaymentMethod = "cash_on_pickup";
export type PaymentStatus = "unpaid" | "paid" | "refunded";
export type EventStatus = "draft" | "published" | "archived";
export type DiscountType = "percentage" | "fixed_amount";
export type InventoryTransactionType = "stock_in" | "stock_out" | "adjustment";

export type SugarLevel = "0%" | "25%" | "50%" | "75%" | "100%";
export type IceLevel = "Hot" | "No Ice" | "Less Ice" | "Regular Ice" | "Extra Ice";

export interface Profile {
  id: string;
  full_name: string;
  email: string | null;
  phone_number: string | null;
  avatar_url: string | null;
  account_type: AccountType;
  equipped_border_id: string | null;
  created_at: string;
  updated_at: string;
  equipped_border?: ProfileBorder | null;
}

export interface Business {
  id: string;
  owner_id: string;
  name: string;
  slug: string;
  description: string | null;
  business_type: string;
  logo_url: string | null;
  address: string;
  contact_number: string;
  email: string;
  operating_hours: string;
  business_status: BusinessStatus;
  rejection_reason: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  is_active: boolean;
  closed_at: string | null;
  closed_by: string | null;
  closure_reason: string | null;
  created_at: string;
  updated_at: string;
  owner?: Pick<Profile, "id" | "full_name" | "email"> | null;
}

export interface BusinessOwnershipTransfer {
  id: string;
  business_id: string;
  from_owner_id: string;
  to_user_id: string;
  status: OwnershipTransferStatus;
  notes: string | null;
  requested_at: string;
  expires_at: string;
  responded_by: string | null;
  responded_at: string | null;
  business?: Pick<
    Business,
    "id" | "name" | "slug" | "business_type" | "logo_url" | "business_status"
  > | null;
  from_owner?: Pick<Profile, "id" | "full_name" | "email" | "avatar_url"> | null;
  to_user?: Pick<Profile, "id" | "full_name" | "email" | "avatar_url"> | null;
}

export interface BusinessMembership {
  id: string;
  business_id: string;
  user_id: string;
  member_role: MemberRole;
  is_active: boolean;
  invited_by: string | null;
  joined_at: string;
  business?: Business | null;
  user?: Pick<Profile, "id" | "full_name" | "email" | "phone_number" | "avatar_url"> | null;
}

export interface StaffInvitation {
  id: string;
  business_id: string;
  invited_email: string;
  invited_role: Exclude<MemberRole, "owner">;
  status: InvitationStatus;
  invited_by: string;
  accepted_by: string | null;
  expires_at: string;
  created_at: string;
  accepted_at: string | null;
}

export interface Category {
  id: string;
  business_id: string;
  name: string;
  description: string | null;
  is_active: boolean;
  created_at: string;
}

export interface ProductSize {
  id: string;
  business_id: string;
  product_id: string;
  size_name: string;
  price: number;
  is_available: boolean;
}

export interface AddOn {
  id: string;
  business_id: string;
  name: string;
  description: string | null;
  is_available: boolean;
}

export interface ProductAddOn {
  business_id: string;
  product_id: string;
  add_on_id: string;
  additional_price: number;
  add_on?: AddOn;
}

export interface Product {
  id: string;
  business_id: string;
  category_id: string;
  event_id: string | null;
  name: string;
  description: string | null;
  image_url: string | null;
  is_available: boolean;
  is_featured: boolean;
  requires_inventory: boolean;
  created_at: string;
  updated_at: string;
  category?: Category | null;
  event?: EventRecord | null;
  sizes?: ProductSize[];
  product_add_ons?: ProductAddOn[];
}

export interface OrderItemAddon {
  id: string;
  business_id: string;
  order_item_id: string;
  add_on_id: string;
  add_on_name_snapshot: string;
  additional_price: number;
  quantity: number;
}

export interface OrderItem {
  id: string;
  business_id: string;
  order_id: string;
  product_id: string;
  product_size_id: string;
  product_name_snapshot: string;
  size_name_snapshot: string;
  sugar_level: SugarLevel;
  ice_level: IceLevel;
  unit_price: number;
  quantity: number;
  addons?: OrderItemAddon[];
}

export interface OrderStatusHistory {
  id: string;
  business_id: string;
  order_id: string;
  changed_by: string | null;
  old_status: OrderStatus | null;
  new_status: OrderStatus;
  notes: string | null;
  created_at: string;
  actor?: Pick<Profile, "id" | "full_name"> | null;
}

export interface Order {
  id: string;
  business_id: string;
  customer_id: string;
  promotion_id: string | null;
  order_number: string;
  order_status: OrderStatus;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  subtotal: number;
  discount_amount: number;
  total_amount: number;
  customer_notes: string | null;
  inventory_deducted: boolean;
  inventory_deducted_at: string | null;
  created_at: string;
  updated_at: string;
  business?: Pick<Business, "id" | "name" | "slug" | "logo_url" | "address"> | null;
  customer?: Pick<
    Profile,
    "id" | "full_name" | "email" | "phone_number" | "avatar_url" | "equipped_border_id"
  > | null;
  items?: OrderItem[];
  status_history?: OrderStatusHistory[];
  promotion?: Promotion | null;
}

export interface Ingredient {
  id: string;
  business_id: string;
  name: string;
  unit: string;
  current_stock: number;
  reorder_level: number;
  is_active: boolean;
  updated_at: string;
}

export interface ProductIngredient {
  business_id: string;
  product_id: string;
  ingredient_id: string;
  quantity_required: number;
  ingredient?: Ingredient;
}

export interface InventoryTransaction {
  id: string;
  business_id: string;
  ingredient_id: string;
  performed_by: string | null;
  order_id: string | null;
  transaction_type: InventoryTransactionType;
  quantity: number;
  reason: string | null;
  created_at: string;
  ingredient?: Pick<Ingredient, "id" | "name" | "unit"> | null;
  performer?: Pick<Profile, "id" | "full_name"> | null;
}

export interface EventRecord {
  id: string;
  business_id: string;
  title: string;
  description: string | null;
  banner_url: string | null;
  start_date: string;
  end_date: string;
  event_status: EventStatus;
  created_by: string | null;
  created_at: string;
}

export interface Promotion {
  id: string;
  business_id: string;
  event_id: string | null;
  name: string;
  description: string | null;
  discount_type: DiscountType;
  discount_value: number;
  minimum_order_amount: number;
  maximum_discount: number | null;
  usage_limit: number | null;
  start_date: string;
  end_date: string;
  is_active: boolean;
  event?: Pick<EventRecord, "id" | "title" | "event_status" | "start_date" | "end_date"> | null;
}

export interface ProfileBorder {
  id: string;
  business_id: string | null;
  name: string;
  description: string | null;
  image_url: string;
  is_active: boolean;
  created_by: string | null;
  created_at: string;
  business?: Pick<Business, "id" | "name" | "slug"> | null;
}

export interface EventReward {
  id: string;
  business_id: string;
  event_id: string;
  profile_border_id: string;
  required_completed_orders: number;
  created_at: string;
  event?: EventRecord | null;
  profile_border?: ProfileBorder | null;
}

export interface UserBorder {
  user_id: string;
  border_id: string;
  event_reward_id: string | null;
  earned_at: string;
  border?: ProfileBorder | null;
}

export interface CartItemAddon {
  add_on_id: string;
  name: string;
  additional_price: number;
  quantity: number;
}

export interface CartItem {
  cart_key: string;
  business_id: string;
  business_name: string;
  business_slug: string;
  product_id: string;
  product_name: string;
  image_url: string | null;
  product_size_id: string;
  size_name: string;
  unit_price: number;
  sugar_level: SugarLevel;
  ice_level: IceLevel;
  quantity: number;
  addons: CartItemAddon[];
}

export interface BusinessSalesSummary {
  business_id: string;
  business_name: string;
  business_slug: string;
  total_orders: number;
  todays_orders: number;
  total_sales: number;
  todays_sales: number;
  active_pipeline_order_value: number;
  todays_pipeline_order_value: number;
  pending_orders: number;
  accepted_orders: number;
  preparing_orders: number;
  ready_orders: number;
  completed_orders: number;
  cancelled_orders: number;
  low_stock_ingredients: number;
}
