import { format, formatDistanceToNow, isToday, isYesterday } from 'date-fns';
import { es } from 'date-fns/locale';
import { parseUTC } from '../../../utils/dateUtils';

export function capitalizeTag(tag) {
  if (!tag) return '';
  return tag
    .split(' ')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

export function calculateAge(birthDate) {
  if (!birthDate) return null;
  const birth = parseUTC(birthDate);
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const monthDiff = today.getMonth() - birth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
    age--;
  }
  return age;
}

export function formatDateNice(date) {
  if (!date) return '';
  const dateObj = typeof date === 'string' ? parseUTC(date) : date;
  if (isToday(dateObj)) {
    return `Hoy, ${format(dateObj, 'HH:mm', { locale: es })}`;
  }
  if (isYesterday(dateObj)) {
    return `Ayer, ${format(dateObj, 'HH:mm', { locale: es })}`;
  }
  return format(dateObj, "dd 'de' MMMM 'de' yyyy", { locale: es });
}

export function getRelativeTime(date) {
  if (!date) return '';
  const dateObj = typeof date === 'string' ? parseUTC(date) : date;
  return formatDistanceToNow(dateObj, { addSuffix: true, locale: es });
}
