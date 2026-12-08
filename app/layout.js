import './globals.css';
import './reference.css';
import {siteName} from '../lib/brand.js';

export const metadata={title:siteName,description:'Multi-company real estate operations'};
export default function Layout({children}){return <html lang="en"><body>{children}</body></html>}
