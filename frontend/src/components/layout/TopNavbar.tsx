import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, ChevronDown, KeyRound, LogOut, Menu, Search } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChangePasswordModal } from '@/components/layout/ChangePasswordModal';
import { useAuth } from '@/features/auth/AuthContext';
import { api } from '@/services/api';

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export function TopNavbar({ onOpenMobileSidebar }: { onOpenMobileSidebar: () => void }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);

  const { data: notifData } = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => {
      const res = await api.get<{ items: NotificationItem[]; unreadCount: number }>(
        '/notifications',
      );
      return res.data;
    },
    enabled: Boolean(user),
  });

  const handleMarkAllRead = async () => {
    await api.patch('/notifications/read-all');
    await queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <>
      <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-[#E2E8F0] bg-white px-4 lg:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileSidebar}
            className="rounded-lg p-2 text-[#64748B] hover:bg-[#F4F6FA] lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="relative hidden sm:block">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#64748B]" />
            <input
              type="text"
              placeholder="Search orders, products, customers..."
              className="w-64 rounded-lg border border-[#E2E8F0] bg-[#F4F6FA] py-1.5 pl-9 pr-3 text-sm text-[#172033] placeholder-[#64748B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB] md:w-80"
            />
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Notifications Bell */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setNotifOpen((v) => !v);
                setProfileOpen(false);
              }}
              className="relative rounded-lg p-2 text-[#64748B] hover:bg-[#F4F6FA] hover:text-[#172033]"
            >
              <Bell className="h-5 w-5" />
              {(notifData?.unreadCount ?? 0) > 0 && (
                <span className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#DC2626] text-[10px] font-bold text-white">
                  {notifData!.unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 mt-2 w-80 rounded-xl border border-[#E2E8F0] bg-white shadow-lg">
                <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3">
                  <span className="text-sm font-semibold text-[#172033]">Notifications</span>
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    className="text-xs text-[#2563EB] hover:underline"
                  >
                    Mark all read
                  </button>
                </div>
                <div className="max-h-64 overflow-y-auto divide-y divide-[#E2E8F0]">
                  {notifData?.items.length ? (
                    notifData.items.map((n) => (
                      <div
                        key={n.id}
                        className={`px-4 py-3 text-xs ${n.isRead ? 'bg-white' : 'bg-blue-50/50'}`}
                      >
                        <p className="font-medium text-[#172033]">{n.title}</p>
                        <p className="mt-0.5 text-[#64748B]">{n.message}</p>
                      </div>
                    ))
                  ) : (
                    <p className="px-4 py-6 text-center text-xs text-[#64748B]">
                      No notifications yet.
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Employee Profile Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setProfileOpen((v) => !v);
                setNotifOpen(false);
              }}
              className="flex items-center gap-2 rounded-lg border border-[#E2E8F0] px-3 py-1.5 text-left hover:bg-[#F4F6FA]"
            >
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#101D35] text-xs font-semibold text-white">
                {user?.firstName?.[0]}
                {user?.lastName?.[0]}
              </div>
              <div className="hidden md:block">
                <p className="text-xs font-semibold text-[#172033]">
                  {user?.firstName} {user?.lastName}
                </p>
                <p className="text-[11px] text-[#64748B]">{user?.roles.join(', ')}</p>
              </div>
              <ChevronDown className="h-4 w-4 text-[#64748B]" />
            </button>

            {profileOpen && (
              <div className="absolute right-0 mt-2 w-56 rounded-xl border border-[#E2E8F0] bg-white py-1 shadow-lg">
                <div className="border-b border-[#E2E8F0] px-4 py-2.5">
                  <p className="text-xs font-semibold text-[#172033]">{user?.email}</p>
                  <p className="text-[11px] text-[#64748B]">{user?.employeeCode}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    setPasswordModalOpen(true);
                  }}
                  className="flex w-full items-center gap-2 px-4 py-2 text-xs text-[#172033] hover:bg-[#F4F6FA]"
                >
                  <KeyRound className="h-3.5 w-3.5 text-[#64748B]" />
                  Change Password
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex w-full items-center gap-2 px-4 py-2 text-xs text-[#DC2626] hover:bg-red-50"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Logout
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <ChangePasswordModal
        open={passwordModalOpen}
        onClose={() => setPasswordModalOpen(false)}
      />
    </>
  );
}
