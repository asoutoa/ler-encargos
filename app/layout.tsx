import type { Metadata } from "next";import "./globals.css";
export const metadata:Metadata={title:"Ler Encargos | Santa Comba",description:"Encarga tus libros y recógelos en Ler Librerías de Santa Comba."};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="es"><body>{children}</body></html>}