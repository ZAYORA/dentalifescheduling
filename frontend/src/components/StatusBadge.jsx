import React from 'react';
import { getStatusBadgeClass, getStatusLabel } from '../utils/scheduleUtils';

export function StatusBadge({ status }) {
  return <span className={`badge ${getStatusBadgeClass(status)}`}>• {getStatusLabel(status)}</span>;
}
