import {createClient} from "@supabase/supabase-js";
export function publicClient(){return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!)}
export function adminClient(){const secret=process.env.SUPABASE_SECRET_KEY;if(!secret)throw Error("Server secret missing");return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,secret,{auth:{persistSession:false,autoRefreshToken:false}})}
