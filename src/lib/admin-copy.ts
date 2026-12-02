import { useI18n } from "@/lib/i18n";

const copy = {
  en: {
    overview: "Overview", notifications: "Registration orders", pending: "Awaiting your decision",
    received: "New registration received", review: "Review registrations", noOrders: "No pending registration orders.",
    allRoles: "All roles", role: "Role", previous: "Previous page", next: "Next page", page: "Page",
    recent: "Recent activity", awaiting: "Resources awaiting review", deletions: "Open deletion requests",
    refresh: "Refresh", refreshError: "Updates unavailable. Please refresh to try again.",
    usersSearch: "Search users by name, email or class", siteTitle: "Site title", total: "Results",
    notificationsEmpty: "No new registrations since your last visit.",
  },
  ar: {
    overview: "نظرة عامة", notifications: "طلبات التسجيل", pending: "بانتظار قرارك",
    received: "تم استلام طلب تسجيل جديد", review: "مراجعة طلبات التسجيل", noOrders: "لا توجد طلبات تسجيل معلقة.",
    allRoles: "كل الأدوار", role: "الدور", previous: "الصفحة السابقة", next: "الصفحة التالية", page: "الصفحة",
    recent: "النشاط الأخير", awaiting: "موارد بانتظار المراجعة", deletions: "طلبات حذف مفتوحة",
    refresh: "تحديث", refreshError: "التحديثات غير متاحة. أعد التحديث للمحاولة مجدداً.",
    usersSearch: "البحث بالاسم أو البريد أو القسم", siteTitle: "اسم الموقع", total: "النتائج",
    notificationsEmpty: "لا توجد تسجيلات جديدة منذ زيارتك الأخيرة.",
  },
  fr: {
    overview: "Vue d’ensemble", notifications: "Demandes d’inscription", pending: "En attente de votre décision",
    received: "Nouvelle inscription reçue", review: "Examiner les inscriptions", noOrders: "Aucune demande d’inscription en attente.",
    allRoles: "Tous les rôles", role: "Rôle", previous: "Page précédente", next: "Page suivante", page: "Page",
    recent: "Activité récente", awaiting: "Ressources à examiner", deletions: "Demandes de suppression ouvertes",
    refresh: "Actualiser", refreshError: "Mises à jour indisponibles. Actualisez pour réessayer.",
    usersSearch: "Rechercher par nom, e-mail ou classe", siteTitle: "Nom du site", total: "Résultats",
    notificationsEmpty: "Aucune nouvelle inscription depuis votre dernière visite.",
  },
} as const;

export function useAdminCopy() {
  return copy[useI18n().locale];
}