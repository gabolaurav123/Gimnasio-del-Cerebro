import { ArrowUpRight, Send, Globe, Play } from "lucide-react";
import { socialLink, networks, type Network, type SocialProfiles } from "../../lib/site-profile";
import { whatsappUrl } from "../../lib/whatsapp";
import { SocialIcon } from "./SocialIcon";

export function SocialLinks({ profiles, whatsapp }: {profiles: SocialProfiles; whatsapp: string}) {
  return <nav className="gym-social" aria-label="Redes sociales">
    {(Object.keys(networks) as Network[]).map(network => {
      const href = socialLink(network,profiles[network]);
      if (!href) return null;
      return <a key={network} href={href} target="_blank" rel="noopener noreferrer">
        {network === "telegram" ? <Send size={18}/> : network === "youtube" ? <Play size={18}/> : network === "facebook" ? <Globe size={18}/> : <SocialIcon network={network} size={18}/>}
        {networks[network][0]}<ArrowUpRight size={14}/>
      </a>;
    })}
    <a href={whatsappUrl("Hola, quisiera información sobre Gimnasio del Cerebro.", whatsapp)} target="_blank" rel="noopener noreferrer"><SocialIcon network="whatsapp" size={18}/>WhatsApp<ArrowUpRight size={14}/></a>
  </nav>;
}
