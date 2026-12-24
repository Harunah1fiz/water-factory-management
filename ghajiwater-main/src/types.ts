export type PageId =
  | 'dashboard'
  | 'raw-materials'
  | 'production'
  | 'packing-wages'
  | 'finished-stock'
  | 'expenses'
  | 'petty-cash'
  | 'trucks-dispatch'
  | 'sales-customers'
  | 'reports'
  | 'users-staff'
  | 'notifications'
  | 'settings';

export type DateRangePreset = 'today' | 'week' | 'month' | 'all' | 'custom';

export interface DateFilterState {
  preset: DateRangePreset;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
}

export type UserRole =
  | 'owner'
  | 'manager'
  | 'accountant'
  | 'supervisor'
  | 'dispatch';

export interface StaffMember {
  id: string;
  name: string;
  role: UserRole;
  roleLabel: string;
  phone: string;
  email: string;
  department: string;
  status: 'active' | 'on_leave';
  joinedDate: string;
  avatarUrl?: string;
}

export interface LeatherSpecConfig {
  id: string;
  name: string; // e.g., "38 Micron 50cl Virgin LDPE"
  expectedYieldPerKg: number; // e.g., 1000 bags/kg
  standardRollWeightKg: number;
}

export interface FactorySettings {
  factoryName: string;
  location: string;
  currency: string;
  timezone: string;
  defaultPackingRatePerBag: number; // default 7 NGN
  standardBagSellingPrice: number;  // e.g., 350 NGN per bag of 20 sachets
  leatherSpecs: LeatherSpecConfig[];
  expenseApprovalLimit: number;
  highFuelAlertThreshold: number;
  lowStockLeatherKg: number;
  lowStockFinishedBags: number;
  lowStockPackingBags: number;
  outerPackingBagsStock: number; // Outer LDPE bundle bags in stock
  notifications: {
    productionVariance: boolean;
    lowStock: boolean;
    pendingApprovals: boolean;
    unreconciledDispatch: boolean;
    unusualSpending: boolean;
    customerDebts: boolean;
  };
}

export interface RawMaterialRoll {
  id: string;
  rollCode: string; // e.g. "RL-2026-104A"
  purchaseId: string;
  invoiceNumber: string;
  supplier: string;
  purchaseDate: string; // YYYY-MM-DD
  specification: string;
  originalWeightKg: number;
  remainingWeightKg: number;
  costPerKg: number;
  totalRollCost: number;
  status: 'available' | 'in_use' | 'depleted';
}

export interface RawMaterialPurchase {
  id: string;
  invoiceNumber: string;
  supplier: string;
  purchaseDate: string;
  specification: string;
  totalWeightKg: number;
  totalCost: number;
  paymentMethod: 'Bank Transfer' | 'Cash' | 'Supplier Credit';
  rollsCount: number;
  notes: string;
  receiptName?: string;
  recordedBy: string;
}

export type RawMovementType =
  | 'received'
  | 'issued_to_production'
  | 'returned_usable'
  | 'waste'
  | 'adjustment';

export interface RawMaterialMovement {
  id: string;
  date: string;
  rollCode: string;
  specification: string;
  type: RawMovementType;
  weightChangeKg: number; // positive for received/returned, negative for issued/waste
  balanceAfterKg: number;
  reference: string;
  notes: string;
  recordedBy: string;
}

export interface ProductionBatch {
  id: string;
  batchCode: string; // e.g. "PRD-2026-0412"
  date: string; // YYYY-MM-DD
  shift: 'Morning (6am - 2pm)' | 'Afternoon (2pm - 10pm)' | 'Night (10pm - 6am)';
  specification: string;
  rollId: string;
  rollCode: string;
  issuedKg: number;
  usableReturnedKg: number;
  wasteKg: number;
  netConsumedKg: number;
  rawMaterialCostPerKg: number;
  machine: string;
  operator: string;
  expectedYieldPerKg: number;
  expectedBags: number;
  actualProducedBags: number;
  acceptedBags: number;
  rejectedBags: number;
  packedBagsSoFar: number;
  supervisorNotes: string;
  status: 'normal' | 'review_required';
}

export interface PackingSession {
  id: string;
  sessionCode: string;
  batchId: string;
  batchCode: string;
  date: string;
  workerOrTeam: string;
  acceptedBagsPacked: number;
  rejectedBagsFound: number;
  ratePerBag: number;
  totalWage: number;
  paymentStatus: 'paid' | 'unpaid';
  notes: string;
}

export type FinishedMovementType =
  | 'production_in'
  | 'truck_dispatch'
  | 'direct_sale'
  | 'good_return'
  | 'damaged'
  | 'reconciliation_adjustment';

export interface FinishedStockMovement {
  id: string;
  date: string;
  type: FinishedMovementType;
  quantityChange: number; // + or -
  balanceAfter: number;
  reference: string;
  reason: string;
  recordedBy: string;
}

export type ExpenseCategory =
  | 'Raw materials'
  | 'Production wages'
  | 'Fuel and transport'
  | 'Electricity and generator costs'
  | 'Repairs and maintenance'
  | 'Salaries'
  | 'Packaging and consumables'
  | 'Rent and administration'
  | 'Other expenses';

// Legacy approval values remain readable for previously saved expenses.
export type ExpenseStatus = 'recorded' | 'paid' | 'pending' | 'approved' | 'rejected';

export interface ExpenseApprovalEvent {
  date: string;
  actorName: string;
  actorRole: string;
  action: 'submitted' | 'approved' | 'rejected' | 'paid';
  note?: string;
}

export interface ExpenseRecord {
  id: string;
  reference: string; // EXP-2026-081
  date: string;
  category: ExpenseCategory;
  description: string;
  amount: number;
  recipient: string;
  paymentMethod: 'Bank Transfer' | 'Cash' | 'POS / Corporate Card' | 'Petty Cash';
  submittedById: string;
  submittedByName: string;
  receiptReference: string; // e.g., "RCP-9921" or "" if missing
  hasReceipt: boolean;
  notes: string;
  status: ExpenseStatus;
  rejectionReason?: string;
  history: ExpenseApprovalEvent[];
}

export interface PettyCashClaimItem {
  id: string;
  description: string;
  amount: number;
  receiptRef: string;
  approved: boolean;
}

export interface PettyCashAdvance {
  id: string;
  reference: string; // PC-2026-019
  date: string;
  recipient: string;
  purpose: string;
  cashIssued: number;
  expensesClaimed: PettyCashClaimItem[];
  authorisedDeductions: number;
  cashReturned: number;
  status: 'open' | 'reconciled';
  notes: string;
}

export interface Truck {
  id: string;
  truckCode: string; // TRK-01
  registrationNumber: string; // LND-482-XJ
  model: string;
  capacityBags: number;
  assignedDriverId: string;
  status: 'available' | 'on_trip' | 'maintenance';
  maintenanceNotes: string;
}

export interface Driver {
  id: string;
  name: string;
  phone: string;
  licenseNumber: string;
  assignedTruckId: string;
  commissionRatePerBag?: number;
}

export interface DriverCommission {
  id: string;
  driverId: string;
  driverName: string;
  dispatchNumber: string;
  deliveryDate: string;
  bagsDelivered: number;
  ratePerBag: number;
  totalCommission: number;
}

export interface TripReconciliation {
  reconciledAt: string;
  bagsSold: number;
  goodBagsReturned: number;
  damagedBags: number;
  otherAdjustments: number;
  adjustmentNotes: string;
  cashCollected: number;
  bankTransfersReceived: number;
  creditSalesAmount: number;
  creditCustomerId?: string;
  actualTripExpenses: number;
  stockDifference: number; // bagsLoaded - (sold + returned + damaged + otherAdjustments)
  cashDifference: number;  // expectedRevenue - (cashCollected + bankTransfersReceived + creditSalesAmount)
  notes: string;
}

export interface Route { id:number; name:string; price:string; active:boolean }
export interface Policy { sales_rate:string; loading_rate:string; sales_basis:string; loading_basis:string }
export interface DayRecord {
 id:number; truck:string; driver:string; date:string; code:string; driver_name:string; capacity:number;
 opening:number; loaded:number; sold:number; returned:number; damaged:number; missing:number; carry:number;
 gross:string; trip_count:number|null; notes:string;
 lines:{route:number;destination:string;price:string;override_reason?:string;sold:number;recorded:number}[];
}
export interface Statement {
 distribution?:number; trip_count?:number|null;
  id:number; version:number; truck:string; code:string; date:string; drivers:string[]; trips:number[];
  status:string; loaded:number; sold:number; returned:number; damaged:number; missing:number; carry:number;
  fuel_receipt?:string; customer:string; gross:string; fuel:string; feeding:string; sales:string; loading:string; other:string;
  deductions:string; expected:string; cash_due:string; actual:string; transfer:string; credit:string;
  variance:string; notes:string; policy:Policy; extras:{description:string;amount:string;receipt?:string}[];
  adjustment_reason:string; sales_adjusted?:string; loading_adjusted?:string;
  events?:{actor:string;created:string;action:string;reason:string;snapshot:Statement}[];
}
export interface DispatchTrip {
  route_id?:number; registration_at_load?:string; trip_number?:number; carry_in?:number; settlement?:number;
  outcome?:{sold:number;returned:number;damaged:number;missing:number;carry:number;notes:string};

  id: string;
  dispatchNumber: string; // DSP-2026-089
  dateTime: string;       // ISO or YYYY-MM-DDTHH:mm
  date: string;           // YYYY-MM-DD
  driverId: string;
  driverName: string;
  truckId: string;
  truckCode: string;
  truckCapacity: number;
  bagsLoaded: number;
  capacityOverrideReason?: string;
  destination: string;
  customerSummary: string;
  sellingPricePerBag: number;
  estimatedFuelAndTripExpense: number;
  status: 'dispatched' | 'reconciled' | 'discrepancy';
  reconciliation?: TripReconciliation;
}

export interface Customer {
  id: string;
  name: string;
  category: 'Wholesale Depot' | 'Retail Cooler' | 'Event & Catering' | 'Walk-in Buyer';
  phone: string;
  location: string;
  openingBalance: number;
}

export interface DirectSale {
  route?:number;
  id: string;
  reference: string; // SAL-2026-304
  date: string;
  customerId: string;
  customerName: string;
  quantityBags: number;
  pricePerBag: number;
  discount: number;
  isReturnOrRefund: boolean;
  totalValue: number; // (quantity * price) - discount (negative or tracked separately if return)
  paymentMethod: 'Cash' | 'Bank Transfer' | 'POS' | 'Credit' | 'Split Payment';
  amountPaid: number;
  outstandingBalance: number;
  responsibleStaff: string;
  notes: string;
}

export interface CustomerPayment {
  id: string;
  reference: string;
  date: string;
  customerId: string;
  customerName: string;
  amount: number;
  paymentMethod: 'Cash' | 'Bank Transfer' | 'POS';
  notes: string;
  recordedBy: string;
}

export interface AppNotification {
  id: string;
  createdAt: string;
  category:
    | 'production_variance'
    | 'low_stock'
    | 'expense_approval'
    | 'truck_discrepancy'
    | 'unusual_spending'
    | 'customer_debt';
  severity: 'info' | 'warning' | 'critical';
  title: string;
  message: string;
  targetPage: PageId;
  targetRecordId?: string;
  read: boolean;
}

export interface ActivityLogItem {
  id: string;
  timestamp: string;
  category: 'purchase' | 'production' | 'packing' | 'expense' | 'dispatch' | 'sale' | 'payment' | 'stock';
  title: string;
  description: string;
  actor: string;
  amountOrQty?: string;
  targetPage: PageId;
}

export interface FactoryState {
  distributionReport?: {
    groups:{date:string;kind:string;label:string;trips:number|null;sold:number;gross:string}[];
    pending:{date:string;truck:string}[];
  };
  daily?:DayRecord[];
  routes?: Route[];
  settlements?: Statement[];

  settings: FactorySettings;
  activeUserId: string;
  staff: StaffMember[];
  purchases: RawMaterialPurchase[];
  rolls: RawMaterialRoll[];
  rawMovements: RawMaterialMovement[];
  batches: ProductionBatch[];
  packingSessions: PackingSession[];
  finishedOpeningStock: number;
  finishedMovements: FinishedStockMovement[];
  expenses: ExpenseRecord[];
  pettyCash: PettyCashAdvance[];
  trucks: Truck[];
  drivers: Driver[];
  dispatches: DispatchTrip[];
  customers: Customer[];
  directSales: DirectSale[];
  customerPayments: CustomerPayment[];
  notifications: AppNotification[];
  activities: ActivityLogItem[];
}


export interface AuthenticatedUser {
  id: number;
  name: string;
  role: UserRole;
  role_label: string;
  email: string;
}
