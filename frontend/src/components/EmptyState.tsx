import React from 'react';
import { Inbox } from 'lucide-react';

interface EmptyStateProps {
  title: string;
  description: string;
  action?: React.ReactNode;
}

export const EmptyState: React.FC<EmptyStateProps> = ({ title, description, action }) => (
  <div className="empty-state">
    <Inbox size={32} color="var(--text-muted)" />
    <h4>{title}</h4>
    <p>{description}</p>
    {action}
  </div>
);
