import React, { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { logoutUser } from '../redux/slices/authSlice';
import { unsubscribeFromWebPush } from '../utils/webPushClient';
import { selectUnreadCount } from '../redux/slices/notificationsSlice';
import { useTranslation } from '../hooks/useTranslation';
import logoTexto from '../assets/logoTexto.png';

function Icon({ name, className='h-5 w-5', strokeWidth='1' }) {
  const s = 'stroke-current';
  switch (name) {
    case 'home':      return <svg viewBox="0 0 24 24" fill="none" className={`${className} ${s}`}><path d="M3 10.5 12 3l9 7.5V21a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1v-10.5Z" strokeWidth={strokeWidth}/></svg>;
    case 'calendar':  return <svg viewBox="0 0 24 24" fill="none" className={`${className} ${s}`}><rect x="3" y="4" width="18" height="18" rx="2" strokeWidth={strokeWidth}/><path d="M16 2v4M8 2v4M3 10h18" strokeWidth={strokeWidth}/></svg>;
    case 'bell':      return <svg viewBox="0 0 24 24" fill="none" className={`${className} ${s}`}><path d="M6 8a6 6 0 1 1 12 0c0 6 2 7 2 7H4s2-1 2-7" strokeWidth={strokeWidth}/><path d="M10 20a2 2 0 0 0 4 0" strokeWidth={strokeWidth}/></svg>;
    case 'file':      return <svg viewBox="0 0 24 24" fill="none" className={`${className} ${s}`}><path d="M6 2h8l4 4v16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Z" strokeWidth={strokeWidth}/><path d="M14 2v6h6" strokeWidth={strokeWidth}/></svg>;
    case 'users':     return <svg viewBox="0 0 24 24" fill="none" className={`${className} ${s}`}><circle cx="9" cy="8" r="3" strokeWidth={strokeWidth}/><path d="M15 11a3 3 0 1 1 6 0" strokeWidth={strokeWidth}/><path d="M3 20a6 6 0 0 1 12 0M15 20a6 6 0 0 1 6 0" strokeWidth={strokeWidth}/></svg>;
    case 'user':      return <svg viewBox="0 0 24 24" fill="none" className={`${className} ${s}`}><circle cx="12" cy="8" r="4" strokeWidth={strokeWidth}/><path d="M4 21a8 8 0 0 1 16 0" strokeWidth={strokeWidth}/></svg>;
    case 'chart':     return <svg viewBox="0 0 24 24" fill="none" className={`${className} ${s}`}><path d="M4 20V4M20 20H4M8 16v-4M12 20V8M16 20v-8" strokeWidth={strokeWidth}/></svg>;
    case 'help':      return <svg viewBox="0 0 24 24" fill="none" className={`${className} ${s}`}><circle cx="12" cy="12" r="10" strokeWidth={strokeWidth}/><path d="M9 9a3 3 0 1 1 5 2.2c-.7.5-1 1-1 1.8V14" strokeWidth={strokeWidth}/><circle cx="12" cy="17" r=".8"/></svg>;
    case 'video':     return <svg viewBox="0 0 24 24" fill="none" className={`${className} ${s}`}><path d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" strokeWidth={strokeWidth}/></svg>;
    case 'chat':      return <svg viewBox="0 0 24 24" fill="none" className={`${className} ${s}`}><path d="M21 11.5a8.38 8.38 0 01-.9 3.8 8.5 8.5 0 01-7.6 4.7 8.38 8.38 0 01-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 01-.9-3.8 8.5 8.5 0 014.7-7.6 8.38 8.38 0 013.8-.9h.5a8.48 8.48 0 018 8v.5z" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round"/></svg>;
    case 'menu':      return <svg viewBox="0 0 24 24" fill="none" className={`${className} ${s}`}><path d="M3 12h18M3 6h18M3 18h18" strokeWidth={strokeWidth} strokeLinecap="round"/></svg>;
    case 'arrowLeft': return <svg viewBox="0 0 24 24" fill="none" className={`${className} ${s}`}><path d="M19 12H5M12 19l-7-7 7-7" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round"/></svg>;
    default: return null;
  }
}

const doctorItemsTop = [
  { to: '/dashboard',    labelKey: 'home',        icon: 'home' },
  { to: '/citas',        labelKey: 'appointments', icon: 'calendar' },
  { to: '/chat',         labelKey: 'chat',        icon: 'chat' },
  { to: '/notificaciones', labelKey: 'notifications', icon: 'bell' },
  { to: '/pacientes',    labelKey: 'patients',    icon: 'users' },
  { to: '/perfil',       labelKey: 'profile',     icon: 'user' },
  { to: '/estadisticas', labelKey: 'statistics',  icon: 'chart' },
];

const secretaryItemsTop = [
  { to: '/dashboard',            labelKey: 'home',        icon: 'home' },
  { to: '/citas',                labelKey: 'appointments', icon: 'calendar' },
  { to: '/chat',                 labelKey: 'chat',        icon: 'chat' },
  { to: '/doctores',             labelKey: 'doctors',    icon: 'users' },
  { to: '/pacientes-secretaria', labelKey: 'patients',   icon: 'users' },
  { to: '/estadisticas',         labelKey: 'statistics', icon: 'chart' },
  { to: '/perfil',               labelKey: 'profile',    icon: 'user' },
];
const itemsBottom = [{ to: '/ayuda', labelKey: 'help', icon: 'help' }];

export default function AppSidebar({ className='', mobileOpen=false, onCloseMobile=()=>{} }) {
  const [isExpanded, setIsExpanded] = useState(true);
  const dispatch = useDispatch();
  const { t } = useTranslation();
  const c = t.common || {};
  const authUser = useSelector((s) => s.auth.user);
  const userTypeFromState = useSelector((s) => s.auth.userType);
  const userType = userTypeFromState || authUser?.type || (typeof window !== 'undefined' ? localStorage.getItem('userType') : null);
  const isSecretary = userType === 'secretary';
  const notificationUnreadCount = useSelector(selectUnreadCount);

  const itemsTop = isSecretary ? secretaryItemsTop : doctorItemsTop;
  const getLabel = (it) => c[it.labelKey] ?? it.labelKey;

  const btn = (isActive, label) => {
    const baseClasses = `mb-1 flex items-center rounded-xl transition-all duration-300 ease-in-out relative overflow-hidden ${
      isExpanded ? 'w-full px-3 justify-start' : 'w-10 justify-start pl-3'
    }`;
    
    if (isActive) {
      // Match the app background gradient - will be applied via background div
      return `${baseClasses} h-10 text-gray-900`;
    }
    return `${baseClasses} h-10 text-gray-600 hover:bg-white/30 hover:shadow-sm`;
  };

  return (
    <>
      {/* Mobile backdrop — tapping it closes the off-canvas sidebar */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/40 lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}
      <nav
        className={`${isExpanded ? 'w-64' : 'w-16'} fixed inset-y-0 left-0 z-40 transition-transform duration-300 ease-in-out ${mobileOpen ? 'translate-x-0' : '-translate-x-full'} lg:static lg:translate-x-0 lg:z-auto shrink-0 rounded-none lg:rounded-2xl bg-white/90 py-4 pb-2 shadow-xl h-full lg:transition-all lg:duration-300 lg:ease-in-out flex flex-col ${className}`}
      aria-label="Primary"
    >
      {/* Header with Logo */}
      <div className="px-4 mb-4 pb-4 border-b border-gray-200/50 flex flex-col items-center text-center">
        <div className={`flex items-center justify-center w-full transition-all duration-300`}>
          {isExpanded && (
            <div className="overflow-hidden flex justify-center">
              <img 
                src={logoTexto} 
                alt="HeiDoctor" 
                className="h-8 object-contain animate-slide-in-left"
                style={{ maxWidth: '100%' }}
              />
            </div>
          )}
        </div>
        {isExpanded && (
          <p className="mt-2 text-sm font-medium text-gray-600" aria-label={isSecretary ? (c.secretary ?? 'Secretaria') : (c.doctor ?? 'Doctor')}>
            {isSecretary ? (c.secretary ?? 'Secretaria') : (c.doctor ?? 'Doctor')}
          </p>
        )}
      </div>

      <div className="flex flex-col flex-1 min-h-0 px-2">
        {/* Top navigation items */}
        <div className="flex flex-col items-start w-full flex-1 overflow-y-auto">
          {itemsTop.map((it) => (
            <NavLink
              key={it.to}
              to={it.to}
              title={getLabel(it)}
              onClick={onCloseMobile}
              className={({isActive}) => btn(isActive, getLabel(it))}
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <div
                      className="absolute inset-0 rounded-xl"
                      style={{
                        background: 'linear-gradient(135deg, rgba(81, 232, 239, 1), rgba(67, 144, 246, 0.7), rgba(108, 166, 244, 1))',
                        zIndex: 0
                      }}
                    />
                  )}
                  <Icon
                    name={it.icon}
                    className="h-5 w-5 flex-shrink-0 relative"
                    strokeWidth={isActive ? '2' : '1.6'}
                    style={{
                      color: isActive ? '#000000' : '#555',
                      zIndex: 10,
                      opacity: 1
                    }}
                  />
                  {it.to === '/notificaciones' && notificationUnreadCount > 0 && (
                    <span
                      className="flex-shrink-0 min-w-[1.25rem] rounded-full px-1.5 py-0.5 text-xs font-bold text-center relative"
                      style={{ backgroundColor: '#70C1E3', color: '#1C1C1E', zIndex: 10 }}
                      aria-label={`${notificationUnreadCount} sin leer`}
                    >
                      {notificationUnreadCount > 99 ? '99+' : notificationUnreadCount}
                    </span>
                  )}
                  {isExpanded && (
                    <span 
                      className="ml-3 text-sm font-medium truncate animate-slide-in-left relative"
                      style={{ 
                        color: isActive ? '#1C1C1E' : '#555',
                        zIndex: 2
                      }}
                    >
                      {getLabel(it)}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          ))}
        </div>

        {/* Bottom section - fixed at bottom */}
        <div className="flex flex-col items-start w-full pt-2 flex-shrink-0">
          {/* Toggle Button */}
          <button
            onClick={() => setIsExpanded(!isExpanded)}
            className={`mb-2 flex items-center rounded-xl transition-all duration-300 ease-in-out ${
              isExpanded ? 'w-full px-3 justify-start' : 'w-10 justify-start pl-3'
            } h-10 text-gray-600 hover:bg-white/30`}
            aria-label={isExpanded ? c.collapseSidebar : c.expandSidebar}
          >
            <Icon 
              name={isExpanded ? 'arrowLeft' : 'menu'} 
              className="h-5 w-5 flex-shrink-0"
            />
            
          </button>
          
          {/* Help button */}
          {itemsBottom.map((it) => (
            <NavLink
              key={it.to}
              to={it.to}
              title={getLabel(it)}
              onClick={onCloseMobile}
              className={({isActive}) => btn(isActive, getLabel(it))}
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <div 
                      className="absolute inset-0 rounded-xl"
                      style={{
                        background: 'linear-gradient(135deg, rgba(81, 232, 239, 1), rgba(67, 144, 246, 0.7), rgba(108, 166, 244, 1))',
                        zIndex: 1
                      }}
                    />
                  )}
                  <Icon 
                    name={it.icon} 
                    className="h-5 w-5 flex-shrink-0 relative" 
                    style={{ 
                      color: isActive ? '#000000' : '#555',
                      zIndex: 2,
                      strokeWidth: isActive ? '3' : '1.6',
                      filter: isActive ? 'contrast(1.5) brightness(0.6) drop-shadow(0 0 1px rgba(0,0,0,0.3))' : 'none'
                    }}
                  />
                  {isExpanded && (
                    <span 
                      className="ml-3 text-sm font-medium truncate animate-slide-in-left relative"
                      style={{ 
                        color: isActive ? '#1C1C1E' : '#555',
                        zIndex: 2
                      }}
                    >
                      {getLabel(it)}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          ))}
          
          {/* Sign out button */}
          <button
            onClick={() => {
              // Stop this browser receiving pushes once signed out (best-effort).
              unsubscribeFromWebPush();
              dispatch(logoutUser());
            }}
            className={`mb-2 flex items-center rounded-xl transition-all duration-300 ease-in-out ${
              isExpanded ? 'w-full px-3 justify-start' : 'w-10 justify-start pl-3'
            } h-10 text-red-600 hover:bg-red-50`}
            aria-label={c.logOutAria}
          >
            <svg 
              viewBox="0 0 24 24" 
              fill="none" 
              className="h-5 w-5 flex-shrink-0"
              stroke="currentColor"
              strokeWidth="1.6"
            >
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" strokeLinecap="round"/>
              <path d="M16 17l5-5-5-5" strokeLinecap="round" strokeLinejoin="round"/>
              <path d="M21 12H9" strokeLinecap="round"/>
            </svg>
            {isExpanded && (
              <span className="ml-3 text-sm font-medium truncate animate-slide-in-left">
                {c.logOut}
              </span>
            )}
          </button>
        </div>
      </div>
      </nav>
    </>
  );
}
