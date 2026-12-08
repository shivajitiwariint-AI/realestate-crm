import './globals.css';
import './reference.css';
import {siteName} from '../lib/brand.js';

export const metadata={title:siteName,description:'Multi-company real estate operations',icons:{icon:[{url:'/favicon.svg',type:'image/svg+xml'},{url:'/favicon-32x32.png',sizes:'32x32',type:'image/png'},{url:'/favicon-16x16.png',sizes:'16x16',type:'image/png'}],shortcut:'/favicon.ico',apple:'/apple-touch-icon.png'}};
export default function Layout({children}){return <html lang="en"><body>{children}</body></html>}
