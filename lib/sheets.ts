import {createSign} from "node:crypto";
type Item={title:string;author?:string;isbn?:string;quantity:number};
type Customer={name:string;phone:string;email?:string;notes?:string};
export async function exportOrder(code:string,c:Customer,items:Item[]){
 const credentials=JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON||"{}");
 const id=process.env.GOOGLE_SHEETS_ID;
 if(!id||!credentials.client_email||!credentials.private_key)throw new Error("Sheets configuration missing");
 const now=Math.floor(Date.now()/1000);
 const enc=(v:object)=>Buffer.from(JSON.stringify(v)).toString("base64url");
 const unsigned=enc({alg:"RS256",typ:"JWT"})+"."+enc({iss:credentials.client_email,scope:"https://www.googleapis.com/auth/spreadsheets",aud:"https://oauth2.googleapis.com/token",iat:now,exp:now+3600});
 const signature=createSign("RSA-SHA256").update(unsigned).sign(credentials.private_key,"base64url");
 const auth=await fetch("https://oauth2.googleapis.com/token",{method:"POST",body:new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion:unsigned+"."+signature}),signal:AbortSignal.timeout(8000)});
 if(!auth.ok)throw new Error("Sheets authentication HTTP "+auth.status);
 const {access_token}=await auth.json();
 const values=items.map((b,i)=>[code,new Date().toISOString(),c.name,c.phone,c.email||"",b.title,b.author||"",b.isbn||"",b.quantity,"Pendiente","",c.notes||"",code+"-"+(i+1)]);
 const response=await fetch("https://sheets.googleapis.com/v4/spreadsheets/"+encodeURIComponent(id)+"/values/Encargos!A:M:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS",{method:"POST",headers:{Authorization:"Bearer "+access_token,"Content-Type":"application/json"},body:JSON.stringify({values}),signal:AbortSignal.timeout(8000)});
 if(!response.ok)throw new Error("Sheets append HTTP "+response.status);
}
