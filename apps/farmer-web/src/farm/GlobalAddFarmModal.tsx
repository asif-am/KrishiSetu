import { Modal } from '../components/CommonUI';
import { api, type Farm } from '../api';
import FarmFormFields from './FarmFormFields';
import type { FarmerProfile } from '../auth/types';
import { useLanguage } from '../i18n';

export interface GlobalAddFarmModalProps {
  onClose: () => void;
  onSuccess: (farm: Farm) => Promise<void>;
  farmer: FarmerProfile;
  t: ReturnType<typeof useLanguage>['t'];
  language: string;
}

export function GlobalAddFarmModal({
  onClose,
  onSuccess,
  farmer,
  t,
  language,
}: GlobalAddFarmModalProps) {
  const isHindi = language === 'hi';

  return (
    <Modal title={isHindi ? 'नया फार्म पंजीकृत करें' : 'Register Farm Land'} onClose={onClose}>
      <FarmFormFields
        language={language}
        farmer={farmer}
        t={t as unknown as Record<string, string>}
        onClose={onClose}
        onSuccess={async (farm) => {
          // api.farms.create can return an offline optimistic farm with a
          // temp id. The parent refreshes the farm list from the server.
          void api;
          await onSuccess(farm);
        }}
      />
    </Modal>
  );
}

export default GlobalAddFarmModal;
