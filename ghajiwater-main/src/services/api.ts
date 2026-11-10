import type { StaffMember, UserRole } from "../types";
import type {
    RawMaterialPurchase,
    RawMaterialRoll,
    RawMaterialMovement,
} from "../types";
const API_BASE_URL = "http://127.0.0.1:8000/api";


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




export type NewStaffApiRecord = Omit<StaffApiRecord, "id">

export async function testBackend() {
    const response = await fetch(`${API_BASE_URL}`);

        if (!response.ok) {
        throw new Error("Failed to connect to the backend.");
    }

    return response.json();
}


//Retrieve staff record from django
export async function getStaffMembers(): Promise<StaffApiRecord[]> {
    const response = await fetch(`${API_BASE_URL}/staff/`)

    if (!response.ok) {
        throw new Error("Failed to retrieve staff members.");
    }

    return response.json();
}


    export async function createStaffMember(
    staff: NewStaffApiRecord
    ): Promise<StaffApiRecord> {
    const response = await fetch(`${API_BASE_URL}/staff/`, {
        method: "POST",
        headers: {
        "Content-Type": "application/json",
        },
        body: JSON.stringify(staff),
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
    const response = await fetch(`${API_BASE_URL}/staff/${id}/`, {
        method: "PATCH",
        headers: {
            "Content-Type": "application/json",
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
    const response = await fetch(`${API_BASE_URL}/staff/${id}/`, {
        method: "DELETE",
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




