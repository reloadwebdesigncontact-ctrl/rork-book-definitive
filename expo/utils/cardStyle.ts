/**
 * Liquid glass : surface translucide + liseré clair, laisse voir les orbes d'AnimatedBackground.
 * À étaler en DERNIER dans un style pour écraser fond/ombre/elevation existants.
 * elevation: 0 car sur Android une elevation sous un fond translucide dessine une ombre grise à l'intérieur.
 */
export const GLASS = {
  backgroundColor: 'rgba(255, 255, 255, 0.55)',
  borderWidth: 1,
  borderColor: 'rgba(255, 255, 255, 0.85)',
  shadowColor: '#000',
  shadowOffset: { width: 0, height: 8 },
  shadowOpacity: 0.08,
  shadowRadius: 24,
  elevation: 0,
} as const;

export const GLASS_DARK = {
  backgroundColor: 'rgba(255, 255, 255, 0.07)',
  borderWidth: 1,
  borderColor: 'rgba(255, 255, 255, 0.14)',
  shadowOpacity: 0,
  elevation: 0,
} as const;
