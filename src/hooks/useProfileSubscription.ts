import { useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import { supabase, type Profile } from '@/lib/supabase';

// Subscribes to live changes on the current user's profile row.
export function useProfileSubscription() {
  const { user, setProfileState } = useAuth();

  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel(`profile:${user.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'profiles', filter: `id=eq.${user.id}` },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            setProfileState(null);
          } else {
            setProfileState(payload.new as Profile);
          }
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, setProfileState]);
}
