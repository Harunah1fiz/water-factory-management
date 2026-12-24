from rest_framework.permissions import BasePermission


class RoleAccessPermission(BasePermission):
    """Restrict operational API areas using the role on the linked staff profile."""

    ROLE_ACCESS = {
        "/staff/": {"owner"},
        "/raw-materials/": {"owner", "manager", "supervisor", "accountant"},
        "/production-batches/": {"owner", "manager", "supervisor"},
        "/packing-sessions/": {"owner", "manager", "supervisor", "accountant"},
        "/finished-stock/": {"owner", "manager", "supervisor", "dispatch"},
        "/expenses/": {"owner", "manager", "accountant"},
        "/customers/": {"owner", "manager", "accountant", "dispatch"},
        "/direct-sales/": {"owner", "manager", "accountant", "dispatch"},
        "/customer-payments/": {"owner", "manager", "accountant"},
        "/settings/": {"owner", "manager"},
        "/notifications/": {"owner", "manager", "accountant", "supervisor", "dispatch"},
        "/petty-cash/": {"owner", "accountant"},
    }

    def has_permission(self, request, view):
        try:
            role = request.user.staff_profile.role
        except Exception:
            return False
        area = request.path_info.split("/")[2:3]
        if area and area[0] in {
            "drivers",
            "driver-commissions",
            "trucks",
            "routes",
            "dispatches",
            "settlements",
            "daily-distributions",
            "commission-policy",
        }:
            if role in {"owner", "manager"}:
                return True
            if role not in {"dispatch", "accountant"}:
                return False
            if request.method == "GET":
                return area[0] != "commission-policy"
            return area[0] == "settlements" or (
                area[0] in {"dispatches","daily-distributions"}
                and role == "dispatch"
                and request.method == "POST"
            )
        for prefix, roles in self.ROLE_ACCESS.items():
            if request.path_info.startswith("/api" + prefix):
                if prefix == "/settings/" and request.method == "GET":
                    return role in {
                        "owner",
                        "manager",
                        "accountant",
                        "supervisor",
                        "dispatch",
                    }
                if prefix == "/packing-sessions/" and request.method == "PATCH":
                    return role in {"owner", "manager", "accountant"}
                return role in roles
        if request.path_info == "/api/reports/distribution/":
            return role in {"owner", "manager", "accountant"}
        return request.path_info == "/api/"
