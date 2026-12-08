import type { StaffMember, UserRole, RawMovementType, Driver, DriverCommission, ProductionBatch, PackingSession, FinishedStockMovement, FinishedMovementType, ExpenseRecord, Truck, DispatchTrip, Customer, DirectSale, CustomerPayment, TripReconciliation, FactorySettings, AppNotification, PettyCashAdvance } from "../types";
import type {
    RawMaterialPurchase,
    RawMaterialRoll,
    RawMaterialMovement,
} from "../types";
import { getCsrfToken } from "./auth";
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || "/api").replace(/\/+$/, "");

async function csrfHeaders(): Promise<Record<string, string>> {
  let token = document.cookie.split(";").map((part) => part.trim()).find((part) => part.startsWith("csrftoken="))?.slice("csrftoken=".length);
  if (!token) {
    await getCsrfToken();
    token = document.cookie.split(";").map((part) => part.trim()).find((part) => part.startsWith("csrftoken="))?.slice("csrftoken=".length);
  }
  if (!token) throw new Error("Could not prepare the security token. Refresh and try again.");
  return { "X-CSRFToken": decodeURIComponent(token) };
}


export interface StaffApiRecord {
    id: number;
    name: string;
    role: string;
    role_label: string;
    phone: string;
    email: string;
    department: string;
    status: string;
    joined_date: string;
    avatar_url: string;
}

export interface PettyCashLedgerRecord {
  id: number;
  transaction_type: "opening" | "replenishment" | "expense";
  date: string;
  category: string;
  description: string;
  amount: string;
  reference: string | null;
  recorded_by: string;
  created_at: string;
}

export interface PettyCashLedgerSnapshot {
  opening_balance: string;
  current_balance: string;
  transactions: PettyCashLedgerRecord[];
}

export async function getPettyCashLedger(): Promise<PettyCashLedgerSnapshot> {
  const response = await fetch(`${API_BASE_URL}/petty-cash/`, { credentials: "include" });
  if (!response.ok) throw apiError("Could not load petty cash ledger.", await response.text());
  return response.json();
}

export async function recordPettyCashTransaction(input: Omit<PettyCashLedgerRecord, "id" | "created_at">): Promise<PettyCashLedgerRecord> {
  const response = await fetch(`${API_BASE_URL}/petty-cash/`, {
    method: "POST", credentials: "include",
    headers: { "Content-Type": "application/json", ...(await csrfHeaders()) },
    body: JSON.stringify(input),
  });
  if (!response.ok) throw apiError("Could not save petty cash transaction.", await response.text());
  return response.json();
}


export interface RawMaterialPurchaseApiRecord {
    id: number;
    invoice_number: string;
    supplier: string;
    purchase_date: string;
    specification: string;
    rolls_count: number;
    total_weight_kg: string;
    total_cost: string;
    payment_method: string;
    receipt_name: string;
    notes: string;
    recorded_by: string;
}

export interface RawMaterialRollApiRecord {
    id: number;
    purchase: number;
    roll_code: string;
    specification: string;
    original_weight_kg: string;
    remaining_weight_kg: string;
    cost_per_kg: string;
    supplier: string;
    purchase_date: string;
    status: "available" | "in_use" | "depleted";
}

export interface RawMaterialMovementApiRecord {
    id: number;
    roll: number;
    movement_type: string;
    weight_change_kg: string;
    balance_after_kg: string;
    reference: string;
    notes: string;
    recorded_by: string;
    movement_date: string;
}

export interface RawMaterialsSnapshot {
  purchases: RawMaterialPurchase[];
  rolls: RawMaterialRoll[];
  movements: RawMaterialMovement[];
}

function apiError(message: string, body: string): Error {
  try {
    const parsed = JSON.parse(body) as Record<string, unknown>;
    return new Error(Object.entries(parsed).map(([key, value]) => `${key}: ${Array.isArray(value) ? value.join(", ") : String(value)}`).join("; "));
  } catch {
    return new Error(`${message}${body ? ` ${body}` : ""}`);
  }
}

export async function getRawMaterials(): Promise<RawMaterialsSnapshot> {
  const [purchaseResponse, rollResponse, movementResponse] = await Promise.all([
    fetch(`${API_BASE_URL}/raw-materials/purchases/`, { credentials: "include" }),
    fetch(`${API_BASE_URL}/raw-materials/rolls/`, { credentials: "include" }),
    fetch(`${API_BASE_URL}/raw-materials/movements/`, { credentials: "include" }),
  ]);
  for (const response of [purchaseResponse, rollResponse, movementResponse]) {
    if (!response.ok) throw apiError("Could not load raw materials.", await response.text());
  }
  const [purchases, rawRolls, movements] = await Promise.all([
    purchaseResponse.json() as Promise<RawMaterialPurchaseApiRecord[]>,
    rollResponse.json() as Promise<RawMaterialRollApiRecord[]>,
    movementResponse.json() as Promise<RawMaterialMovementApiRecord[]>,
  ]);
  const purchaseById = new Map(purchases.map((p) => [String(p.id), p]));
  const rollById = new Map(rawRolls.map((r) => [String(r.id), r]));
  return {
    purchases: purchases.map(convertApiPurchase),
    rolls: rawRolls.map((roll) => {
      const converted = convertApiRoll(roll);
      const purchase = purchaseById.get(String(roll.purchase));
      return { ...converted, invoiceNumber: purchase?.invoice_number ?? "" };
    }),
    movements: movements.map((movement) => {
      const roll = rollById.get(String(movement.roll));
      return convertApiMovement(movement, roll?.roll_code ?? "Unknown roll", roll?.specification ?? "");
    }),
  };
}

export interface NewRawPurchase {
  supplier: string;
  purchaseDate: string;
  invoiceNumber: string;
  specification: string;
  totalCost: number;
  paymentMethod: string;
  rolls: Array<{ rollCode: string; weightKg: number }>;
  notes: string;
  receiptName?: string;
  recordedBy: string;
}

export async function createRawPurchase(input: NewRawPurchase): Promise<void> {
  const securityHeaders = await csrfHeaders();
  const response = await fetch(`${API_BASE_URL}/raw-materials/purchases/`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", ...securityHeaders },
    body: JSON.stringify({
      supplier: input.supplier,
      purchase_date: input.purchaseDate,
      invoice_number: input.invoiceNumber,
      specification: input.specification,
      total_cost: input.totalCost,
      payment_method: input.paymentMethod,
      notes: input.notes,
      receipt_name: input.receiptName ?? "",
      recorded_by: input.recordedBy,
      rolls: input.rolls.map((roll, index) => ({
        roll_code: roll.rollCode.trim() || `RL-${Date.now().toString().slice(-6)}-${index + 1}`,
        weight_kg: roll.weightKg,
      })),
    }),
  });
  if (!response.ok) throw apiError("Could not save raw material purchase.", await response.text());
}

export async function createRawMovement(input: {
  rollId: string;
  type: RawMovementType;
  weightChangeKg: number;
  reference: string;
  notes: string;
  recordedBy: string;
}): Promise<void> {
  const typeMap: Record<RawMovementType, string> = {
    received: "received",
    issued_to_production: "issued",
    returned_usable: "returned_usable",
    waste: "waste",
    adjustment: "adjustment",
  };
  const securityHeaders = await csrfHeaders();
  const response = await fetch(`${API_BASE_URL}/raw-materials/movements/`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", ...securityHeaders },
    body: JSON.stringify({
      roll: Number(input.rollId),
      movement_type: typeMap[input.type],
      weight_change_kg: input.weightChangeKg,
      reference: input.reference,
      notes: input.notes,
      recorded_by: input.recordedBy,
    }),
  });
  if (!response.ok) throw apiError("Could not save stock movement.", await response.text());
}

interface FleetDriverApiRecord {
  id: number;
  external_id: string;
  name: string;
  phone: string;
  license_number: string;
  assigned_truck_id: string;
  commission_rate_per_bag: string;
}

interface DriverCommissionApiRecord {
  id: number;
  driver_id: string;
  driver_name: string;
  dispatch_number: string;
  delivery_date: string;
  bags_delivered: number;
  rate_per_bag: string;
  total_commission: string;
}

export function convertApiDriver(record: FleetDriverApiRecord): Driver {
  return {
    id: record.external_id,
    name: record.name,
    phone: record.phone,
    licenseNumber: record.license_number,
    assignedTruckId: record.assigned_truck_id,
    commissionRatePerBag: Number(record.commission_rate_per_bag),
  };
}

export function convertApiDriverCommission(record: DriverCommissionApiRecord): DriverCommission {
  return {
    id: String(record.id),
    driverId: record.driver_id,
    driverName: record.driver_name,
    dispatchNumber: record.dispatch_number,
    deliveryDate: record.delivery_date,
    bagsDelivered: record.bags_delivered,
    ratePerBag: Number(record.rate_per_bag),
    totalCommission: Number(record.total_commission),
  };
}

export async function getFleetDrivers(): Promise<Driver[]> {
  const response = await fetch(`${API_BASE_URL}/drivers/`, { credentials: "include" });
  if (!response.ok) throw apiError("Could not load fleet drivers.", await response.text());
  const records = await response.json() as FleetDriverApiRecord[];
  return records.map(convertApiDriver);
}

export async function saveFleetDriver(driver: Driver): Promise<Driver> {
  const securityHeaders = await csrfHeaders();
  const response = await fetch(`${API_BASE_URL}/drivers/`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", ...securityHeaders },
    body: JSON.stringify({
      external_id: driver.id,
      name: driver.name,
      phone: driver.phone,
      license_number: driver.licenseNumber,
      assigned_truck_id: driver.assignedTruckId,
      commission_rate_per_bag: driver.commissionRatePerBag ?? 4,
    }),
  });
  if (!response.ok) throw apiError("Could not save driver commission settings.", await response.text());
  return convertApiDriver(await response.json() as FleetDriverApiRecord);
}

export async function getDriverCommissions(): Promise<DriverCommission[]> {
  const response = await fetch(`${API_BASE_URL}/driver-commissions/`, { credentials: "include" });
  if (!response.ok) throw apiError("Could not load driver commission history.", await response.text());
  const records = await response.json() as DriverCommissionApiRecord[];
  return records.map(convertApiDriverCommission);
}

export async function createDriverCommission(input: {
  driver: Driver;
  dispatchNumber: string;
  deliveryDate: string;
  bagsDelivered: number;
}): Promise<DriverCommission> {
  const securityHeaders = await csrfHeaders();
  const response = await fetch(`${API_BASE_URL}/driver-commissions/`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", ...securityHeaders },
    body: JSON.stringify({
      external_id: input.driver.id,
      name: input.driver.name,
      phone: input.driver.phone,
      license_number: input.driver.licenseNumber,
      assigned_truck_id: input.driver.assignedTruckId,
      commission_rate_per_bag: input.driver.commissionRatePerBag ?? 4,
      dispatch_number: input.dispatchNumber,
      delivery_date: input.deliveryDate,
      bags_delivered: input.bagsDelivered,
    }),
  });
  if (!response.ok) throw apiError("Could not record driver commission.", await response.text());
  return convertApiDriverCommission(await response.json() as DriverCommissionApiRecord);
}




export type NewStaffApiRecord = Omit<StaffApiRecord, "id">

export async function testBackend() {
    const response = await fetch(`${API_BASE_URL}`, { credentials: "include" });

        if (!response.ok) {
        throw new Error("Failed to connect to the backend.");
    }

    return response.json();
}


//Retrieve staff record from django
export async function getStaffMembers(): Promise<StaffApiRecord[]> {
    const response = await fetch(`${API_BASE_URL}/staff/`, { credentials: "include" })

    if (!response.ok) {
        throw new Error("Failed to retrieve staff members.");
    }

    return response.json();
}


    export async function createStaffMember(
    staff: NewStaffApiRecord,
    account: { username: string; password: string },
): Promise<StaffApiRecord> {
    const securityHeaders = await csrfHeaders();
    const response = await fetch(`${API_BASE_URL}/staff/`, {
        method: "POST",
        credentials: "include",
        headers: {
        "Content-Type": "application/json",
        ...securityHeaders,
        },
        body: JSON.stringify({ ...staff, ...account }),
    });

    if (!response.ok) {
        const errorDetails = await response.text();
        throw new Error(`Failed to create staff member: ${errorDetails}`);
    }

    return response.json();
    }




// Convert a Django staff record into the format React uses.
export function convertApiStaffToFrontend(
  staff: StaffApiRecord
): StaffMember {
  return {
    id: String(staff.id),
    name: staff.name,
    role: staff.role as UserRole,
    roleLabel: staff.role_label,
    phone: staff.phone,
    email: staff.email,
    department: staff.department,
    status: staff.status as "active" | "on_leave",
    joinedDate: staff.joined_date,
    avatarUrl: staff.avatar_url,
  };
}

export async function updateStaffMember(id: string, staff: Partial<NewStaffApiRecord>):Promise<StaffApiRecord>{
    const securityHeaders = await csrfHeaders();
    const response = await fetch(`${API_BASE_URL}/staff/${id}/`, {
        method: "PATCH",
        credentials: "include",
        headers: {
            "Content-Type": "application/json",
            ...securityHeaders,
        },
        body: JSON.stringify(staff)
    });

    if (!response.ok) {
        const errorDetails = await response.text();
        throw new Error(`Failed to update staff member: ${errorDetails}`)
    }

    return response.json();
}


// Delete a staff member from the Django backend.
export async function deleteStaffMember(id: string): Promise<void> {
    const securityHeaders = await csrfHeaders();
    const response = await fetch(`${API_BASE_URL}/staff/${id}/`, {
        method: "DELETE",
        credentials: "include",
        headers: securityHeaders,
    });

    if (!response.ok) {
        const errorDetails = await response.text();
        throw new Error(`Failed to delete staff member: ${errorDetails}`);
    }

}



export function convertApiPurchase(
    purchase: RawMaterialPurchaseApiRecord
): RawMaterialPurchase {
    return {
        id: String(purchase.id),
        invoiceNumber: purchase.invoice_number,
        supplier: purchase.supplier,
        purchaseDate: purchase.purchase_date,
        specification: purchase.specification,
        totalWeightKg: Number(purchase.total_weight_kg),
        totalCost: Number(purchase.total_cost),
        paymentMethod: purchase.payment_method as RawMaterialPurchase["paymentMethod"],
        rollsCount: purchase.rolls_count,
        notes: purchase.notes,
        receiptName: purchase.receipt_name,
        recordedBy: purchase.recorded_by,
    };
}

export function convertApiRoll(
    roll: RawMaterialRollApiRecord
): RawMaterialRoll {
    return {
        id: String(roll.id),
        rollCode: roll.roll_code,
        purchaseId: String(roll.purchase),
        invoiceNumber: "",
        supplier: roll.supplier,
        purchaseDate: roll.purchase_date,
        specification: roll.specification,
        originalWeightKg: Number(roll.original_weight_kg),
        remainingWeightKg: Number(roll.remaining_weight_kg),
        costPerKg: Number(roll.cost_per_kg),
        totalRollCost:
            Number(roll.original_weight_kg) * Number(roll.cost_per_kg),
        status: roll.status,
    };
}

export function convertApiMovement(
    movement: RawMaterialMovementApiRecord,
    rollCode: string,
    specification: string
): RawMaterialMovement {
    const typeMap = {
        received: "received",
        issued: "issued_to_production",
        returned_usable: "returned_usable",
        waste: "waste",
        adjustment: "adjustment",
    } as const;

    return {
        id: String(movement.id),
        date: movement.movement_date,
        rollCode,
        specification,
        type: typeMap[movement.movement_type as keyof typeof typeMap] ?? "adjustment",
        weightChangeKg: Number(movement.weight_change_kg),
        balanceAfterKg: Number(movement.balance_after_kg),
        reference: movement.reference,
        notes: movement.notes,
        recordedBy: movement.recorded_by,
    };
}





interface ProductionBatchApiRecord {
  id:number; batch_code:string; date:string; shift:ProductionBatch["shift"]; specification:string; roll:number; roll_id:number; roll_code:string;
  issued_kg:string; usable_returned_kg:string; waste_kg:string; net_consumed_kg:string; raw_cost_per_kg:string; machine:string; operator:string;
  expected_yield_per_kg:string; expected_bags:number; actual_produced_bags:number; accepted_bags:number; rejected_bags:number; packed_bags_so_far:number;
  supervisor_notes:string; status:ProductionBatch["status"];
}
function convertProductionBatch(r:ProductionBatchApiRecord):ProductionBatch {
 return {id:String(r.id),batchCode:r.batch_code,date:r.date,shift:r.shift,specification:r.specification,rollId:String(r.roll_id||r.roll),rollCode:r.roll_code,
 issuedKg:Number(r.issued_kg),usableReturnedKg:Number(r.usable_returned_kg),wasteKg:Number(r.waste_kg),netConsumedKg:Number(r.net_consumed_kg),
 rawMaterialCostPerKg:Number(r.raw_cost_per_kg),machine:r.machine,operator:r.operator,expectedYieldPerKg:Number(r.expected_yield_per_kg),
 expectedBags:r.expected_bags,actualProducedBags:r.actual_produced_bags,acceptedBags:r.accepted_bags,rejectedBags:r.rejected_bags,
 packedBagsSoFar:r.packed_bags_so_far,supervisorNotes:r.supervisor_notes,status:r.status};
}
export async function getProductionBatches():Promise<ProductionBatch[]> {
 const response=await fetch(API_BASE_URL+"/production-batches/",{credentials:"include"});
 if(!response.ok)throw apiError("Could not load production batches.",await response.text());
 return (await response.json() as ProductionBatchApiRecord[]).map(convertProductionBatch);
}
export async function createProductionBatch(input:{batchCode:string;date:string;shift:ProductionBatch["shift"];specification:string;rollId:string;issuedKg:number;usableReturnedKg:number;wasteKg:number;machine:string;operator:string;expectedYieldPerKg:number;actualProducedBags:number;acceptedBags:number;rejectedBags:number;supervisorNotes:string;recordedBy:string}):Promise<ProductionBatch>{
 const response=await fetch(API_BASE_URL+"/production-batches/",{method:"POST",credentials:"include",headers:{"Content-Type":"application/json",...(await csrfHeaders())},
 body:JSON.stringify({batch_code:input.batchCode,date:input.date,shift:input.shift,specification:input.specification,roll:Number(input.rollId),issued_kg:input.issuedKg,
 usable_returned_kg:input.usableReturnedKg,waste_kg:input.wasteKg,machine:input.machine,operator:input.operator,expected_yield_per_kg:input.expectedYieldPerKg,
 actual_produced_bags:input.actualProducedBags,accepted_bags:input.acceptedBags,rejected_bags:input.rejectedBags,supervisor_notes:input.supervisorNotes,recorded_by:input.recordedBy})});
 if(!response.ok)throw apiError("Could not save production batch.",await response.text());
 return convertProductionBatch(await response.json() as ProductionBatchApiRecord);
}

interface PackingSessionApiRecord{id:number;session_code:string;batch:number;batch_id:number;batch_code:string;date:string;worker_or_team:string;accepted_bags_packed:number;rejected_bags_found:number;rate_per_bag:string;total_wage:string;payment_status:"paid"|"unpaid";notes:string}
function convertPackingSession(r:PackingSessionApiRecord):PackingSession{return{id:String(r.id),sessionCode:r.session_code,batchId:String(r.batch_id||r.batch),batchCode:r.batch_code,date:r.date,workerOrTeam:r.worker_or_team,acceptedBagsPacked:r.accepted_bags_packed,rejectedBagsFound:r.rejected_bags_found,ratePerBag:Number(r.rate_per_bag),totalWage:Number(r.total_wage),paymentStatus:r.payment_status,notes:r.notes}}
export async function getPackingSessions():Promise<PackingSession[]>{const response=await fetch(API_BASE_URL+"/packing-sessions/",{credentials:"include"});if(!response.ok)throw apiError("Could not load packing sessions.",await response.text());return(await response.json() as PackingSessionApiRecord[]).map(convertPackingSession)}
export async function createPackingSession(input:{sessionCode:string;batchId:string;date:string;workerOrTeam:string;acceptedBagsPacked:number;rejectedBagsFound:number;ratePerBag:number;paymentStatus:"paid"|"unpaid";notes:string;recordedBy:string}):Promise<PackingSession>{
 const response=await fetch(API_BASE_URL+"/packing-sessions/",{method:"POST",credentials:"include",headers:{"Content-Type":"application/json",...(await csrfHeaders())},body:JSON.stringify({session_code:input.sessionCode,batch:Number(input.batchId),date:input.date,worker_or_team:input.workerOrTeam,accepted_bags_packed:input.acceptedBagsPacked,rejected_bags_found:input.rejectedBagsFound,rate_per_bag:input.ratePerBag,payment_status:input.paymentStatus,notes:input.notes,recorded_by:input.recordedBy})});
 if(!response.ok)throw apiError("Could not save packing session.",await response.text());return convertPackingSession(await response.json() as PackingSessionApiRecord);
}
export async function updatePackingSessionPayment(id:string,paymentStatus:"paid"|"unpaid"):Promise<PackingSession>{const response=await fetch(API_BASE_URL+"/packing-sessions/",{method:"PATCH",credentials:"include",headers:{"Content-Type":"application/json",...(await csrfHeaders())},body:JSON.stringify({id:Number(id),payment_status:paymentStatus})});if(!response.ok)throw apiError("Could not update packing wage payment status.",await response.text());return convertPackingSession(await response.json() as PackingSessionApiRecord)}

interface FinishedMovementApiRecord{id:number;date:string;movement_type:FinishedMovementType;quantity_change:number;balance_after:number;reference:string;reason:string;recorded_by:string}
function convertFinishedMovement(r:FinishedMovementApiRecord):FinishedStockMovement{return{id:String(r.id),date:r.date,type:r.movement_type,quantityChange:r.quantity_change,balanceAfter:r.balance_after,reference:r.reference,reason:r.reason,recordedBy:r.recorded_by}}
export async function getFinishedStockLedger():Promise<{openingStock:number;currentStock:number;movements:FinishedStockMovement[]}>{const response=await fetch(API_BASE_URL+"/finished-stock/",{credentials:"include"});if(!response.ok)throw apiError("Could not load finished stock ledger.",await response.text());const d=await response.json() as {opening_stock:number;current_stock:number;movements:FinishedMovementApiRecord[]};return{openingStock:d.opening_stock,currentStock:d.current_stock,movements:d.movements.map(convertFinishedMovement)}}
export async function createFinishedStockMovement(input:{date:string;type:FinishedMovementType;quantityChange:number;reference:string;reason:string;recordedBy:string}):Promise<FinishedStockMovement>{const response=await fetch(API_BASE_URL+"/finished-stock/",{method:"POST",credentials:"include",headers:{"Content-Type":"application/json",...(await csrfHeaders())},body:JSON.stringify({date:input.date,movement_type:input.type,quantity_change:input.quantityChange,reference:input.reference,reason:input.reason,recorded_by:input.recordedBy})});if(!response.ok)throw apiError("Could not save finished stock movement.",await response.text());return convertFinishedMovement(await response.json() as FinishedMovementApiRecord)}

interface ExpenseApiRecord {id:number;reference:string;date:string;category:ExpenseRecord["category"];description:string;amount:string;recipient:string;payment_method:ExpenseRecord["paymentMethod"];submitted_by_id:string;submitted_by_name:string;receipt_reference:string;has_receipt:boolean;notes:string;status:ExpenseRecord["status"];history:ExpenseRecord["history"]}
function convertExpense(r:ExpenseApiRecord):ExpenseRecord{return{id:String(r.id),reference:r.reference,date:r.date,category:r.category,description:r.description,amount:Number(r.amount),recipient:r.recipient,paymentMethod:r.payment_method,submittedById:r.submitted_by_id,submittedByName:r.submitted_by_name,receiptReference:r.receipt_reference,hasReceipt:r.has_receipt,notes:r.notes,status:r.status,history:r.history}}
export async function getExpenses():Promise<ExpenseRecord[]>{const response=await fetch(API_BASE_URL+"/expenses/",{credentials:"include"});if(!response.ok)throw apiError("Could not load expenses.",await response.text());return(await response.json() as ExpenseApiRecord[]).map(convertExpense)}
export async function createExpense(record:ExpenseRecord):Promise<ExpenseRecord>{const response=await fetch(API_BASE_URL+"/expenses/",{method:"POST",credentials:"include",headers:{"Content-Type":"application/json",...(await csrfHeaders())},body:JSON.stringify({reference:record.reference,date:record.date,category:record.category,description:record.description,amount:record.amount,recipient:record.recipient,payment_method:record.paymentMethod,submitted_by_id:record.submittedById,submitted_by_name:record.submittedByName,receipt_reference:record.receiptReference,has_receipt:record.hasReceipt,notes:record.notes,status:record.status,history:record.history})});if(!response.ok)throw apiError("Could not save expense.",await response.text());return convertExpense(await response.json() as ExpenseApiRecord)}
export async function markExpensePaidApi(id:string,actorName:string,actorRole:string,date:string):Promise<ExpenseRecord>{const response=await fetch(API_BASE_URL+`/expenses/${id}/`,{method:"PATCH",credentials:"include",headers:{"Content-Type":"application/json",...(await csrfHeaders())},body:JSON.stringify({status:"paid",actor_name:actorName,actor_role:actorRole,date})});if(!response.ok)throw apiError("Could not update expense payment status.",await response.text());return convertExpense(await response.json() as ExpenseApiRecord)}

interface TruckApiRecord {external_id:string;truck_code:string;registration_number:string;model:string;capacity_bags:number;assigned_driver_id:string;status:Truck["status"];maintenance_notes:string}
const convertTruck=(r:TruckApiRecord):Truck=>({id:r.external_id,truckCode:r.truck_code,registrationNumber:r.registration_number,model:r.model,capacityBags:r.capacity_bags,assignedDriverId:r.assigned_driver_id,status:r.status,maintenanceNotes:r.maintenance_notes});
const truckPayload=(t:Truck)=>({external_id:t.id,truck_code:t.truckCode,registration_number:t.registrationNumber,model:t.model,capacity_bags:t.capacityBags,assigned_driver_id:t.assignedDriverId,status:t.status,maintenance_notes:t.maintenanceNotes});
export async function getTrucks():Promise<Truck[]>{const r=await fetch(API_BASE_URL+"/trucks/",{credentials:"include"});if(!r.ok)throw apiError("Could not load trucks.",await r.text());return(await r.json() as TruckApiRecord[]).map(convertTruck)}
export async function saveTruckApi(t:Truck):Promise<Truck>{const r=await fetch(API_BASE_URL+"/trucks/",{method:"POST",credentials:"include",headers:{"Content-Type":"application/json",...(await csrfHeaders())},body:JSON.stringify(truckPayload(t))});if(!r.ok)throw apiError("Could not save truck.",await r.text());return convertTruck(await r.json() as TruckApiRecord)}
interface DispatchApiRecord {id:number;dispatch_number:string;date_time:string;date:string;driver_id:string;driver_name:string;truck_id:string;truck_code:string;truck_capacity:number;bags_loaded:number;capacity_override_reason:string;destination:string;customer_summary:string;selling_price_per_bag:string;estimated_fuel_and_trip_expense:string;status:DispatchTrip["status"];reconciliation:TripReconciliation|null}
const convertDispatch=(r:DispatchApiRecord):DispatchTrip=>({id:String(r.id),dispatchNumber:r.dispatch_number,dateTime:r.date_time,date:r.date,driverId:r.driver_id,driverName:r.driver_name,truckId:r.truck_id,truckCode:r.truck_code,truckCapacity:r.truck_capacity,bagsLoaded:r.bags_loaded,capacityOverrideReason:r.capacity_override_reason,destination:r.destination,customerSummary:r.customer_summary,sellingPricePerBag:Number(r.selling_price_per_bag),estimatedFuelAndTripExpense:Number(r.estimated_fuel_and_trip_expense),status:r.status,reconciliation:r.reconciliation??undefined});
export async function getDispatches():Promise<DispatchTrip[]>{const r=await fetch(API_BASE_URL+"/dispatches/",{credentials:"include"});if(!r.ok)throw apiError("Could not load dispatches.",await r.text());return(await r.json() as DispatchApiRecord[]).map(convertDispatch)}
export async function createDispatch(input:Omit<DispatchTrip,"id"|"status"|"reconciliation"|"truckCode"|"truckCapacity"> & {recordedBy:string}):Promise<DispatchTrip>{const r=await fetch(API_BASE_URL+"/dispatches/",{method:"POST",credentials:"include",headers:{"Content-Type":"application/json",...(await csrfHeaders())},body:JSON.stringify({dispatch_number:input.dispatchNumber,date_time:input.dateTime,date:input.date,driver_id:input.driverId,driver_name:input.driverName,truck_external_id:input.truckId,bags_loaded:input.bagsLoaded,capacity_override_reason:input.capacityOverrideReason??"",destination:input.destination,customer_summary:input.customerSummary,selling_price_per_bag:input.sellingPricePerBag,estimated_fuel_and_trip_expense:input.estimatedFuelAndTripExpense,recorded_by:input.recordedBy})});if(!r.ok)throw apiError("Could not dispatch truck.",await r.text());return convertDispatch(await r.json() as DispatchApiRecord)}
export async function reconcileDispatchApi(id:string,reconciliation:TripReconciliation):Promise<DispatchTrip>{const r=await fetch(API_BASE_URL+"/dispatches/",{method:"PATCH",credentials:"include",headers:{"Content-Type":"application/json",...(await csrfHeaders())},body:JSON.stringify({id:Number(id),reconciliation})});if(!r.ok)throw apiError("Could not reconcile dispatch.",await r.text());return convertDispatch(await r.json() as DispatchApiRecord)}
interface CustomerApiRecord {id:number;external_id:string;name:string;category:Customer["category"];phone:string;location:string;opening_balance:string}
const convertCustomer=(r:CustomerApiRecord):Customer=>({id:r.external_id,name:r.name,category:r.category,phone:r.phone,location:r.location,openingBalance:Number(r.opening_balance)});
export async function getCustomers():Promise<Customer[]>{const r=await fetch(API_BASE_URL+"/customers/",{credentials:"include"});if(!r.ok)throw apiError("Could not load customers.",await r.text());return(await r.json() as CustomerApiRecord[]).map(convertCustomer)}
export async function saveCustomerApi(c:Customer):Promise<Customer>{const r=await fetch(API_BASE_URL+"/customers/",{method:"POST",credentials:"include",headers:{"Content-Type":"application/json",...(await csrfHeaders())},body:JSON.stringify({external_id:c.id,name:c.name,category:c.category,phone:c.phone,location:c.location,opening_balance:c.openingBalance})});if(!r.ok)throw apiError("Could not save customer.",await r.text());return convertCustomer(await r.json() as CustomerApiRecord)}
interface SaleApiRecord {id:number;reference:string;date:string;customer_id:string;customer_name:string;quantity_bags:number;price_per_bag:string;discount:string;is_return_or_refund:boolean;total_value:string;payment_method:DirectSale["paymentMethod"];amount_paid:string;outstanding_balance:string;responsible_staff:string;notes:string}
const convertSale=(r:SaleApiRecord):DirectSale=>({id:String(r.id),reference:r.reference,date:r.date,customerId:r.customer_id,customerName:r.customer_name,quantityBags:r.quantity_bags,pricePerBag:Number(r.price_per_bag),discount:Number(r.discount),isReturnOrRefund:r.is_return_or_refund,totalValue:Number(r.total_value),paymentMethod:r.payment_method,amountPaid:Number(r.amount_paid),outstandingBalance:Number(r.outstanding_balance),responsibleStaff:r.responsible_staff,notes:r.notes});
export async function getDirectSales():Promise<DirectSale[]>{const r=await fetch(API_BASE_URL+"/direct-sales/",{credentials:"include"});if(!r.ok)throw apiError("Could not load direct sales.",await r.text());return(await r.json() as SaleApiRecord[]).map(convertSale)}
export async function createDirectSale(s:DirectSale):Promise<DirectSale>{const r=await fetch(API_BASE_URL+"/direct-sales/",{method:"POST",credentials:"include",headers:{"Content-Type":"application/json",...(await csrfHeaders())},body:JSON.stringify({reference:s.reference,date:s.date,customer_external_id:s.customerId,quantity_bags:s.quantityBags,price_per_bag:s.pricePerBag,discount:s.discount,is_return_or_refund:s.isReturnOrRefund,payment_method:s.paymentMethod,amount_paid:s.amountPaid,responsible_staff:s.responsibleStaff,notes:s.notes})});if(!r.ok)throw apiError("Could not save direct sale.",await r.text());return convertSale(await r.json() as SaleApiRecord)}
interface PaymentApiRecord {id:number;reference:string;date:string;customer_id:string;customer_name:string;amount:string;payment_method:CustomerPayment["paymentMethod"];notes:string;recorded_by:string}
const convertCustomerPayment=(r:PaymentApiRecord):CustomerPayment=>({id:String(r.id),reference:r.reference,date:r.date,customerId:r.customer_id,customerName:r.customer_name,amount:Number(r.amount),paymentMethod:r.payment_method,notes:r.notes,recordedBy:r.recorded_by});
export async function getCustomerPayments():Promise<CustomerPayment[]>{const r=await fetch(API_BASE_URL+"/customer-payments/",{credentials:"include"});if(!r.ok)throw apiError("Could not load customer payments.",await r.text());return(await r.json() as PaymentApiRecord[]).map(convertCustomerPayment)}
export async function createCustomerPayment(p:CustomerPayment):Promise<CustomerPayment>{const r=await fetch(API_BASE_URL+"/customer-payments/",{method:"POST",credentials:"include",headers:{"Content-Type":"application/json",...(await csrfHeaders())},body:JSON.stringify({reference:p.reference,date:p.date,customer_external_id:p.customerId,amount:p.amount,payment_method:p.paymentMethod,notes:p.notes,recorded_by:p.recordedBy})});if(!r.ok)throw apiError("Could not save customer payment.",await r.text());return convertCustomerPayment(await r.json() as PaymentApiRecord)}
export async function getFactorySettings():Promise<FactorySettings|null>{const r=await fetch(API_BASE_URL+"/settings/",{credentials:"include"});if(!r.ok)throw apiError("Could not load factory settings.",await r.text());return((await r.json()) as {settings:FactorySettings|null}).settings}
export async function saveFactorySettings(settings:FactorySettings):Promise<FactorySettings>{const r=await fetch(API_BASE_URL+"/settings/",{method:"PUT",credentials:"include",headers:{"Content-Type":"application/json",...(await csrfHeaders())},body:JSON.stringify(settings)});if(!r.ok)throw apiError("Could not save factory settings.",await r.text());return((await r.json()) as {settings:FactorySettings}).settings}
export async function getFactoryNotifications():Promise<AppNotification[]>{const r=await fetch(API_BASE_URL+"/notifications/",{credentials:"include"});if(!r.ok)throw apiError("Could not load notifications.",await r.text());return await r.json() as AppNotification[]}
export async function saveFactoryNotification(n:AppNotification):Promise<AppNotification>{const r=await fetch(API_BASE_URL+"/notifications/",{method:"POST",credentials:"include",headers:{"Content-Type":"application/json",...(await csrfHeaders())},body:JSON.stringify(n)});if(!r.ok)throw apiError("Could not save notification.",await r.text());return await r.json() as AppNotification}
export async function markFactoryNotificationRead(id?:string):Promise<AppNotification[]>{const r=await fetch(API_BASE_URL+"/notifications/",{method:"PATCH",credentials:"include",headers:{"Content-Type":"application/json",...(await csrfHeaders())},body:JSON.stringify(id?{id}:{mark_all:true})});if(!r.ok)throw apiError("Could not update notifications.",await r.text());return await r.json() as AppNotification[]}
interface PettyAdvanceApiRecord {id:number;external_id:string;reference:string;date:string;recipient:string;purpose:string;cash_issued:string;expenses_claimed:PettyCashAdvance["expensesClaimed"];authorised_deductions:string;cash_returned:string;status:PettyCashAdvance["status"];notes:string}
const convertPettyAdvance=(r:PettyAdvanceApiRecord):PettyCashAdvance=>({id:r.external_id,reference:r.reference,date:r.date,recipient:r.recipient,purpose:r.purpose,cashIssued:Number(r.cash_issued),expensesClaimed:r.expenses_claimed,authorisedDeductions:Number(r.authorised_deductions),cashReturned:Number(r.cash_returned),status:r.status,notes:r.notes});
export async function getPettyCashAdvances():Promise<PettyCashAdvance[]>{const r=await fetch(API_BASE_URL+"/petty-cash/advances/",{credentials:"include"});if(!r.ok)throw apiError("Could not load petty cash advances.",await r.text());return(await r.json() as PettyAdvanceApiRecord[]).map(convertPettyAdvance)}
export async function createPettyCashAdvance(a:PettyCashAdvance):Promise<PettyCashAdvance>{const r=await fetch(API_BASE_URL+"/petty-cash/advances/",{method:"POST",credentials:"include",headers:{"Content-Type":"application/json",...(await csrfHeaders())},body:JSON.stringify({external_id:a.id,reference:a.reference,date:a.date,recipient:a.recipient,purpose:a.purpose,cash_issued:a.cashIssued,expenses_claimed:a.expensesClaimed,authorised_deductions:a.authorisedDeductions,cash_returned:a.cashReturned,status:a.status,notes:a.notes})});if(!r.ok)throw apiError("Could not issue petty cash advance.",await r.text());return convertPettyAdvance(await r.json() as PettyAdvanceApiRecord)}
export async function reconcilePettyCashAdvanceApi(a:PettyCashAdvance):Promise<PettyCashAdvance>{const r=await fetch(API_BASE_URL+"/petty-cash/advances/",{method:"PATCH",credentials:"include",headers:{"Content-Type":"application/json",...(await csrfHeaders())},body:JSON.stringify({id:a.id,expenses_claimed:a.expensesClaimed,authorised_deductions:a.authorisedDeductions,cash_returned:a.cashReturned,status:a.status,notes:a.notes})});if(!r.ok)throw apiError("Could not reconcile petty cash advance.",await r.text());return convertPettyAdvance(await r.json() as PettyAdvanceApiRecord)}
