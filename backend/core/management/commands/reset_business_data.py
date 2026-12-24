import os

from django.apps import apps
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group, Permission
from django.contrib.contenttypes.models import ContentType
from django.core.management.base import BaseCommand, CommandError
from django.db import connections, transaction
from django.db.models.deletion import ProtectedError

from core.models import StaffMember


CONFIRMATION = "RESET-BUSINESS-DATA"


def _normalized_path(path):
    return os.path.normcase(os.path.realpath(os.path.expanduser(str(path))))


class Command(BaseCommand):
    help = (
        "Delete business records while preserving users, staff profiles, and "
        "authorization configuration. Defaults to a dry run."
    )

    def add_arguments(self, parser):
        parser.add_argument("--database", default="default")
        parser.add_argument(
            "--confirm-db",
            help="Exact database path displayed by the dry run.",
        )
        parser.add_argument(
            "--confirm",
            help=f"Required destructive confirmation: {CONFIRMATION}",
        )

    def handle(self, *args, **options):
        alias = options["database"]
        connection = connections[alias]
        if connection.vendor != "sqlite":
            raise CommandError("This reset command is intended for SQLite databases.")

        database_path = str(connection.settings_dict["NAME"])
        self.stdout.write(f"Database path: {database_path}")
        models = self._models_to_clear()
        self._print_preserved_counts(alias)
        total = self._print_business_counts(models, alias)

        if options["confirm"] != CONFIRMATION:
            self.stdout.write(
                self.style.WARNING(
                    "Dry run only; no rows were changed. Review the database path "
                    "and counts before executing."
                )
            )
            self.stdout.write(
                "To execute, rerun with --confirm "
                f"{CONFIRMATION} --confirm-db \"{database_path}\""
            )
            return

        confirmed_path = options["confirm_db"]
        if not confirmed_path or _normalized_path(confirmed_path) != _normalized_path(
            database_path
        ):
            raise CommandError(
                "--confirm-db must exactly match the database path printed above."
            )

        deleted_count = self._delete_business_records(models, alias)
        self.stdout.write(
            self.style.SUCCESS(
                f"Reset complete. Deleted {deleted_count} business/auth-session/admin-log "
                "rows. User accounts, staff profiles, groups, permissions, and content "
                "types were preserved."
            )
        )

    @staticmethod
    def _models_to_clear():
        preserved = {
            get_user_model(),
            StaffMember,
            Group,
            Permission,
            ContentType,
        }
        return [
            model
            for model in apps.get_models()
            if model not in preserved
            and model._meta.managed
            and not model._meta.auto_created
            and not model._meta.proxy
        ]

    def _print_preserved_counts(self, alias):
        preserved_models = (
            get_user_model(),
            StaffMember,
            Group,
            Permission,
            ContentType,
        )
        preserved_counts = ", ".join(
            f"{model._meta.label}="
            f"{model._base_manager.using(alias).count()}"
            for model in preserved_models
        )
        self.stdout.write(f"Preserved records: {preserved_counts}")

    def _print_business_counts(self, models, alias):
        total = 0
        self.stdout.write("Records that would be deleted:")
        for model in models:
            count = model._base_manager.using(alias).count()
            if count:
                total += count
                self.stdout.write(f"  {model._meta.label}: {count}")
        self.stdout.write(f"Total rows: {total}")
        return total

    def _delete_business_records(self, models, alias):
        deleted_count = 0
        with transaction.atomic(using=alias):
            while True:
                progress = 0
                for model in models:
                    manager = model._base_manager.using(alias)
                    for object_id in manager.order_by("-pk").values_list(
                        "pk", flat=True
                    ):
                        try:
                            _, deleted = manager.filter(pk=object_id).delete()
                        except ProtectedError:
                            continue
                        progress += sum(deleted.values())

                remaining = {
                    model._meta.label: model._base_manager.using(alias).count()
                    for model in models
                }
                remaining = {
                    label: count for label, count in remaining.items() if count
                }
                if not remaining:
                    break
                if not progress:
                    details = ", ".join(
                        f"{label}={count}" for label, count in remaining.items()
                    )
                    raise CommandError(
                        "Could not safely delete all business records because "
                        f"protected relations remain: {details}"
                    )
                deleted_count += progress
        return deleted_count
