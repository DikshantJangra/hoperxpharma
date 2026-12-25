"use client"
import { useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import Link from "next/link"
import { FiChevronRight, FiLock } from "react-icons/fi"
import { sidebarConfig } from "./sidebarConfig"
import Logo from "@/components/ui/Logo"
import { usePermissions } from "@/contexts/PermissionContext"
import { useAuthStore } from "@/lib/store/auth-store"
import { useBusinessType } from "@/contexts/BusinessTypeContext"
import { TrialBadge } from "./TrialBadge"
import { useFeatureAccess } from "@/lib/hooks/useFeatureAccess"
import { usePremiumTheme } from "@/lib/hooks/usePremiumTheme"
import { useBillingState } from "@/lib/hooks/useBillingState"
import { isDemoAllowedPath } from "@/lib/constants/demo-mode"

interface SidebarProps {
    isOpen: boolean
    isMobile?: boolean
    expandedItems: string[]
    onToggleItem: (item: string) => void
    onClose?: () => void
    onExpand?: () => void
}

export default function Sidebar({ isOpen, isMobile, expandedItems, onToggleItem, onClose, onExpand }: SidebarProps) {
    const { isPremium, tokens } = usePremiumTheme();
    const { primaryStore } = useAuthStore();
    const isDemo = !!primaryStore?.isDemo;

    if (!Array.isArray(sidebarConfig)) return null;

    return (
        <aside
            className={`
                ${isMobile
                    ? `fixed inset-y-0 left-0 z-50 w-64 transform transition-transform ${isPremium ? tokens.motion.duration + ' ' + tokens.motion.easing : 'duration-300 ease-in-out'} ${isOpen ? 'translate-x-0' : '-translate-x-full'}`
                    : `${isOpen ? 'w-64' : 'w-20'} h-full transition-all ${isPremium ? tokens.motion.duration + ' ' + tokens.motion.easing : 'duration-300'}`
                }
                ${tokens.sidebar.bg} ${tokens.sidebar.border} border-r flex flex-col overflow-hidden
                ${isPremium ? tokens.sidebar.shadow : ''}
            `}
            {...(isPremium ? { 'data-premium': 'true' } : {})}
        >
            <SidebarHeader isOpen={isOpen || !!isMobile} isPremium={isPremium} />
            <nav className="flex-1 py-4 px-3 overflow-y-auto">
                {sidebarConfig.map((section, idx) => (
                    <SidebarSection
                        key={idx}
                        section={section}
                        isOpen={isOpen || !!isMobile}
                        expandedItems={expandedItems || []}
                        onToggleItem={onToggleItem}
                        isPremium={isPremium}
                        onClose={onClose}
                        onExpand={onExpand}
                    />
                ))}
            </nav>
            {/* Trial Badge at bottom - hide for premium or demo mode */}
            {!isPremium && !isDemo && <TrialBadge isOpen={isOpen || !!isMobile} />}
        </aside>
    )
}

function SidebarHeader({ isOpen, isPremium }: { isOpen: boolean; isPremium?: boolean }) {
    const { tokens } = usePremiumTheme();
    return (
        <div className={`h-14 md:h-16 flex items-center justify-center ${isPremium ? tokens.navbarGradient + ' border-white/10' : 'border-gray-100'} border-b px-4 transition-all ${isPremium ? tokens.motion.duration + ' ' + tokens.motion.easing : 'duration-300'}`}>
            <div className="flex items-center gap-3">
                <Logo size="md" showText={isOpen} subtitle={isOpen ? "Dashboard" : undefined} isWhite={isPremium} />
            </div>
        </div>
    )
}

function SidebarSection({ section, isOpen, expandedItems, onToggleItem, isPremium, onClose, onExpand }: any) {
    const { permissions } = usePermissions();
    const { user, primaryStore } = useAuthStore();
    const { businessType } = useBusinessType();
    const { activeModules } = useBillingState();
    const isDemo = !!primaryStore?.isDemo;

    if (!section || !Array.isArray(section.items)) return null;

    // ADMIN users see everything - bypass permission checks
    const isAdmin = user?.role?.toUpperCase() === 'ADMIN';

    // Filter items based on permissions, business type, and demo sandbox limits
    const visibleItems = section.items.filter((item: any) => {
        if (isDemo) {
            if (item.subItems && Array.isArray(item.subItems) && item.subItems.length > 0) {
                if (!item.subItems.some((sub: any) => isDemoAllowedPath(sub.path))) {
                    return false;
                }
            } else if (!item.path || !isDemoAllowedPath(item.path)) {
                return false;
            }
        }

        // Business type filtering (if businessTypes array is defined)
        if (item.businessTypes && Array.isArray(item.businessTypes) && (businessType || activeModules.length > 0)) {
            // Support comma-separated business types (split and trim)
            const storeTypes = businessType ? businessType.split(',').map(t => t.trim()) : [];

            // Item is allowed if AT LEAST ONE of the store's business types is in the item's allowed list
            // OR if any of the active subscription modules (normalized) matches
            const isAllowedByType = storeTypes.some(type => item.businessTypes.includes(type));

            // Map common module codes to full business type names for matching
            const moduleToTypeMap: Record<string, string> = {
                'RETAIL': 'Retail Pharmacy',
                'WHOLESALE': 'Wholesale Pharmacy',
                'HOSPITAL': 'Hospital-based Pharmacy',
                'MULTICHAIN': 'Multi-store Chain'
            };

            const isAllowedByModule = activeModules.some(mod => {
                const typeName = moduleToTypeMap[mod.toUpperCase()];
                return typeName && item.businessTypes.includes(typeName);
            });

            if (!isAllowedByType && !isAllowedByModule) {
                return false;
            }
        }

        // If user is ADMIN, show all items (that passed business type filter)
        if (isAdmin) return true;

        // If no permission required, show the item
        if (!item.requiredPermission) return true;

        // Check if user has the required permission
        return permissions.includes(item.requiredPermission);
    });

    // Don't render section if no items are visible
    if (visibleItems.length === 0) return null;

    return (
        <div className="mb-3">
            {isOpen && <SectionLabel>{section.title}</SectionLabel>}
            {visibleItems.map((item: any, idx: number) => (
                <NavItem
                    key={idx}
                    item={item}
                    isOpen={isOpen}
                    expanded={Array.isArray(expandedItems) && expandedItems.includes(item.label.toLowerCase())}
                    onToggle={() => onToggleItem(item.label.toLowerCase())}
                    onClose={onClose}
                    onExpand={onExpand}
                />
            ))}
        </div>
    )
}

function SectionLabel({ children }: { children: React.ReactNode }) {
    return <div className="px-3 py-2 text-xs font-medium text-gray-400 mt-4 first:mt-0">{children}</div>
}

function NavItem({ item, isOpen, expanded, onToggle, onClose, onExpand }: any) {
    const pathname = usePathname()
    const router = useRouter()
    const { permissions } = usePermissions()
    const { user, primaryStore } = useAuthStore()
    const isDemo = !!primaryStore?.isDemo

    // Check if feature is gated
    // We must call the hook unconditionally to follow Rules of Hooks
    // Use a safe core feature (POS) as fallback for non-gated items
    const featureToCheck = item.gatedFeature || 'POS'
    const accessData = useFeatureAccess(featureToCheck)

    const featureAccess = item.gatedFeature
        ? accessData
        : { hasAccess: true, reason: '', upgradePrompt: '', requiredModules: [], isCore: false }

    const isLocked = !featureAccess.hasAccess

    const hasSubItems = item.subItems && Array.isArray(item.subItems) && item.subItems.length > 0

    // ADMIN users see everything - bypass permission checks
    const isAdmin = user?.role?.toUpperCase() === 'ADMIN'

    // Filter sub-items based on demo limits and permissions
    const visibleSubItems = hasSubItems
        ? item.subItems.filter((subItem: any) => {
            if (isDemo && !isDemoAllowedPath(subItem.path)) return false
            // If user is ADMIN, show all sub-items
            if (isAdmin) return true
            // If no permission required, show the sub-item
            if (!subItem.requiredPermission) return true
            // Check if user has the required permission
            return permissions.includes(subItem.requiredPermission)
        })
        : []

    const hasVisibleSubItems = visibleSubItems.length > 0

    // Check if this exact item path is active
    const isExactActive = item.path ? pathname === item.path : false
    // Check if any child is active (for parent highlighting)
    const hasActiveChild = hasVisibleSubItems && visibleSubItems.some((sub: any) => pathname === sub.path)
    // Combined: either exact match or has active child
    const isActive = isExactActive || hasActiveChild

    // If item has a direct path (no subitems), render as Link or locked button
    if (item.path && !hasVisibleSubItems) {
        // If locked, show as button that redirects to upgrade
        if (isLocked) {
            return (
                <button
                    onClick={() => router.push('/store/billing')}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-md transition-colors text-gray-400 hover:bg-gray-50 opacity-60 cursor-help"
                    title={featureAccess.reason}
                >
                    <div className="flex items-center gap-3">
                        <span className="shrink-0">{item.icon}</span>
                        {isOpen && <span className="text-sm">{item.label}</span>}
                    </div>
                    {isOpen && <FiLock className="w-3.5 h-3.5" />}
                </button>
            )
        }

        // Not locked - normal link
        // If sidebar is collapsed, clicking icon should expand sidebar instead of navigating
        if (!isOpen && onExpand) {
            return (
                <button
                    onClick={onExpand}
                    data-tour={`sidebar-${item.label.toLowerCase().replace(/ /g, '-')}`}
                    className={`w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-md transition-colors ${isActive ? 'bg-emerald-50 text-emerald-600 font-semibold' : 'text-gray-700 hover:bg-gray-50'
                        }`}
                    title={item.label}
                >
                    <span className="shrink-0">{item.icon}</span>
                </button>
            )
        }

        return (
            <Link
                href={item.path}
                onClick={() => onClose?.()}
                data-tour={`sidebar-${item.label.toLowerCase().replace(/ /g, '-')}`}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-md transition-colors ${isActive ? 'bg-emerald-50 text-emerald-600 font-semibold' : 'text-gray-700 hover:bg-gray-50'
                    }`}
            >
                <div className="flex items-center gap-3">
                    <span className="shrink-0">{item.icon}</span>
                    {isOpen && <span className="text-sm">{item.label}</span>}
                </div>
            </Link>
        )
    }

    // If item has subitems, render as expandable button
    // Show lock icon if gated
    const handleClick = () => {
        if (isLocked) {
            router.push('/store/billing')
        } else if (!isOpen && onExpand) {
            // Collapsed sidebar: clicking parent icon should expand the sidebar
            onExpand()
        } else if (hasVisibleSubItems) {
            onToggle()
        }
    }

    return (
        <div className="mb-0.5">
            <button
                onClick={handleClick}
                data-tour={`sidebar-${item.label.toLowerCase().replace(/ /g, '-')}`}
                title={isLocked ? featureAccess.reason : undefined}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-md transition-colors ${isLocked
                    ? 'text-gray-400 hover:bg-gray-50 opacity-60 cursor-help'
                    : hasActiveChild
                        ? 'text-emerald-600 font-semibold'
                        : 'text-gray-700 hover:bg-gray-50'
                    }`}
            >
                <div className="flex items-center gap-3">
                    <span className={`shrink-0 ${hasActiveChild && !isLocked ? 'text-emerald-600' : ''}`}>{item.icon}</span>
                    {isOpen && <span className="text-sm">{item.label}</span>}
                </div>
                {isOpen && (
                    isLocked ? (
                        <FiLock className="w-3.5 h-3.5" />
                    ) : hasVisibleSubItems ? (
                        <FiChevronRight size={16} className={`${hasActiveChild ? 'text-emerald-500' : 'text-gray-400'} transition-transform duration-200 ${expanded ? 'rotate-90' : ''}`} />
                    ) : null
                )}
            </button>
            {isOpen && expanded && hasVisibleSubItems && !isLocked && (
                <div className="ml-9 mt-1 space-y-0.5">{visibleSubItems.map((subItem: any, idx: number) => (
                    <SubItem key={idx} label={subItem.label} path={subItem.path} active={pathname === subItem.path} onClose={onClose} />
                ))}</div>
            )}
        </div>
    )
}

function SubItem({ label, path, active, onClose }: { label: string, path: string, active: boolean, onClose?: () => void }) {
    return (
        <Link
            href={path}
            onClick={() => onClose?.()}
            className={`block w-full text-left px-3 py-2 text-sm rounded-md transition-colors ${active ? 'text-emerald-600 font-semibold bg-emerald-50' : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50'
                }`}
        >
            {label}
        </Link>
    )
}
