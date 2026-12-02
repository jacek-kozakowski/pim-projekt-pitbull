import { supabase } from "@/lib/supabase";
import { Session } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useState } from "react";

type Profile = { nick: string; balance: number; nick_confirmed: boolean };

type AuthState = { session: Session | null; profile: Profile | null; loading: boolean; hasProfileError: boolean; refreshProfile: () => Promise<void> };

const AuthContext = createContext<AuthState>({ session: null, profile: null, loading: true, hasProfileError: false, refreshProfile: async () => { } });

export function AuthProvider({ children }: { children: React.ReactNode }) {
    const [session, setSession] = useState<Session | null>(null);
    const [profile, setProfile] = useState<Profile | null>(null);
    const [loading, setLoading] = useState(true);
    const [hasProfileError, setHasProfileError] = useState(false);

    const userId = session?.user.id;
    const refreshProfile = useCallback(async () => {
        if (!userId) {
            setProfile(null);
            setHasProfileError(false);
            return;
        }
        const { data, error } = await supabase.from('profiles').select('nick, balance, nick_confirmed').eq('id', userId).single();
        setHasProfileError(!!error);
        if (!error) setProfile(data);
    }, [userId]);
    useEffect(() => {
        supabase.auth.getSession().then(({ data }) => {
            setSession(data.session);
            setLoading(false);
        });
        const { data } = supabase.auth.onAuthStateChange((_event, newSession) => {
            setSession(newSession);
        })
        return () => data.subscription.unsubscribe();
    }, []);

    useEffect(() => {
        refreshProfile();
    }, [refreshProfile]);

    return (
        <AuthContext.Provider value={{ session, profile, loading, hasProfileError, refreshProfile }}>
            {children}
        </AuthContext.Provider>
    );
}
export const useAuth = () => useContext(AuthContext);