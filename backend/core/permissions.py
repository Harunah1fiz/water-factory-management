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
        "/trucks/": {"owner", "manager", "dispatch"},
        "/dispatches/": {"owner", "manager", "dispatch"},
        "/settings/": {"owner", "manager"},
        "/notifications/": {"owner", "manager", "accountant", "supervisor", "dispatch"},
        "/petty-cash/": {"owner", "accountant"},
        "/drivers/": {"owner", "manager", "dispatch", "accountant"},
        "/driver-commissions/": {"owner", "manager", "dispatch", "accountant"},
    }

    def has_permission(self, request, view):
        try:
            role = request.user.staff_profile.role
        except Exception:
            return False
        for prefix, roles in self.ROLE_ACCESS.items():
            if request.path_info.startswith("/api" + prefix):
                if prefix == "/settings/" and request.method == "GET":
                    return role in {"owner", "manager", "accountant", "supervisor", "dispatch"}
                if prefix == "/packing-sessions/" and request.method == "PATCH":
                    return role in {"owner", "manager", "accountant"}
                return role in roles
        return role in {"owner", "manager", "accountant", "supervisor", "dispatch"}
