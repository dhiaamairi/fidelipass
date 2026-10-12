export const metadata = { title: "Confidentialité" };

// PROVISOIRE : texte à faire valider par un juriste avant la mise en ligne (RGPD).
export default function PrivacyPage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 px-4 py-10 leading-relaxed">
      <h1 className="text-2xl font-bold">Vos données</h1>
      <p>
        Votre carte de fidélité est proposée par le commerce chez qui vous vous êtes inscrit, qui est responsable du
        traitement de vos données. FidéliPass héberge la carte pour lui, en Europe.
      </p>
      <p>
        Données conservées : votre prénom, votre numéro de téléphone (pour retrouver votre carte) et l&apos;historique de vos
        passages. Elles ne sont jamais partagées avec un autre commerce.
      </p>
      <p>
        Vous recevez des offres sur votre carte seulement si vous l&apos;avez accepté. Vous pouvez supprimer vos données à tout
        moment depuis votre carte (« Supprimer mes données ») ; sans visite pendant 3 ans, elles sont effacées
        automatiquement.
      </p>
      <p className="rounded-xl bg-warning-soft p-4 text-sm text-warning">
        Page provisoire : la politique de confidentialité complète (coordonnées du responsable, durées, droits, sous-traitants)
        doit être rédigée avec un juriste avant la mise en ligne.
      </p>
    </main>
  );
}
