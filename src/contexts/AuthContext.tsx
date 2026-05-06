import React, { createContext, useContext, useEffect, useState } from 'react';
import { 
  onAuthStateChanged, 
  User, 
  signInWithPopup, 
  GoogleAuthProvider, 
  signOut,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail
} from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { UserProfile } from '../types';

interface AuthContextType {
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  signInWithGoogle: () => Promise<void>;
  signUp: (email: string, pass: string, businessName: string) => Promise<void>;
  signIn: (email: string, pass: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setUser(user);
      if (user) {
        const docRef = doc(db, 'users', user.uid);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          setProfile({ id: docSnap.id, ...docSnap.data() } as UserProfile);
        } else {
          // Profile creation logic moved mainly to signUp/signInWithGoogle
          // but we keep a fallback here for robustness
          const newProfile = {
            id: user.uid,
            email: user.email || '',
            businessName: 'My Business',
            createdAt: serverTimestamp(),
          };
          // Only create if it doesn't exist (to avoid overwriting signup data)
          // Actually, if docSnap doesn't exist, we can create it.
          // But we should check if we are currently in a signup flow.
          // For now, we'll just set the local profile if the doc doesn't exist yet,
          // assuming the signUp function will write it soon.
          // Or just leave it null until signUp finishes.
          setProfile(null); 
        }
      } else {
        setProfile(null);
      }
      setLoading(false);
    });

    return unsubscribe;
  }, []);

  const signUp = async (email: string, pass: string, businessName: string) => {
    const result = await createUserWithEmailAndPassword(auth, email, pass);
    const profileData = {
      email,
      businessName,
      createdAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'users', result.user.uid), profileData);
    setProfile({ ...profileData, id: result.user.uid } as UserProfile);
  };

  const signIn = async (email: string, pass: string) => {
    await signInWithEmailAndPassword(auth, email, pass);
  };

  const resetPassword = async (email: string) => {
    await sendPasswordResetEmail(auth, email);
  };

  const signInWithGoogle = async () => {
    const provider = new GoogleAuthProvider();
    const result = await signInWithPopup(auth, provider);
    const user = result.user;
    
    const docRef = doc(db, 'users', user.uid);
    const docSnap = await getDoc(docRef);
    if (!docSnap.exists()) {
      const profileData = {
        email: user.email || '',
        businessName: 'My Business',
        createdAt: serverTimestamp(),
      };
      await setDoc(docRef, profileData);
      setProfile({ ...profileData, id: user.uid } as UserProfile);
    } else {
      setProfile({ id: docSnap.id, ...docSnap.data() } as UserProfile);
    }
  };

  const logout = async () => {
    await signOut(auth);
  };

  return (
    <AuthContext.Provider value={{ 
      user, 
      profile, 
      loading, 
      signInWithGoogle, 
      signUp, 
      signIn, 
      resetPassword, 
      logout 
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
