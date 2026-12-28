import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import GalleryRoute from '@/routes/gallery';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <GalleryRoute />
  </StrictMode>,
);
