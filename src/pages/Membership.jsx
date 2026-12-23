import { Link, useNavigate } from 'react-router-dom';
import PageHero from '../components/PageHero.jsx';
import Icon from '../components/Icon.jsx';
import { BRAND, FAQS, MEMBER_BENEFITS, TIERS } from '../config.js';
import { useAuth } from '../context/authContext.js';

export default function Membership() {
  const { session } = useAuth();
  const navigate = useNavigate();

  const member = session?.role === 'member' && !session.profileMissing ? session : null;
  const isStaff = session?.role === 'staff' && !session.profileMissing;

  const chooseTier = (tierId) => {
    navigate(`/apply?tier=${tierId}`);
  };

  return (
    <>
      <PageHero
        eyebrow="Membership"
        title="Join once. Stand together every day."
        description="Membership is open to any professional driver, owner-operator or small fleet in Ghana. Pick the tier that fits how you work, and the union handles the rest."
      >
        <div className="page-hero-actions">
          {member ? (
            <Link to="/portal" className="btn btn-primary">
              Go to my portal <Icon name="arrowRight" size={16} />
            </Link>
          ) : isStaff ? (
            <Link to="/admin" className="btn btn-primary">
              Admin dashboard <Icon name="arrowRight" size={16} />
            </Link>
          ) : (
            <Link to="/apply" className="btn btn-primary">
              Start your application <Icon name="arrowRight" size={16} />
            </Link>
          )}
          <a href="#tiers" className="btn btn-outline">Compare tiers</a>
        </div>
      </PageHero>

      <section className="section" id="tiers">
        <div className="container">
          <div className="section-head">
            <div>
              <span className="eyebrow">Dues & tiers</span>
              <h2>One union, three ways to belong</h2>
            </div>
            <p className="section-lede">
              Every tier includes representation, the verified load board and the member line. Higher
              tiers add cover for the vehicle and the crew.
            </p>
          </div>

          <div className="tier-grid">
            {TIERS.map((tier) => (
              <article
                key={tier.id}
                className={`tier-card ${tier.featured ? 'tier-card-featured' : ''}`}
              >
                {tier.featured && <span className="tier-flag">Most members choose this</span>}
                <div className="tier-head">
                  <h3>{tier.name}</h3>
                  <p>{tier.tagline}</p>
                </div>
                <div className="tier-price">
                  <strong>GH₵{tier.price}</strong>
                  <span>/ {tier.period}</span>
                </div>
                <p className="tier-copy">{tier.description}</p>
                <ul className="tier-perks">
                  {tier.perks.map((perk) => (
                    <li key={perk}>
                      <Icon name="check" size={15} /> {perk}
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  className={`btn ${tier.featured ? 'btn-primary' : 'btn-outline'} btn-block`}
                  onClick={() => chooseTier(tier.id)}
                >
                  Apply as {tier.name.toLowerCase()}
                </button>
              </article>
            ))}
          </div>

          <p className="tier-note">
            <Icon name="wallet" size={15} />
            Pay monthly by mobile money, bank transfer or cash at Union House. Dues are reviewed at the
            Annual General Meeting and published to members.
          </p>
        </div>
      </section>

      <section className="section section-alt">
        <div className="container">
          <div className="section-head">
            <div>
              <span className="eyebrow">What members get</span>
              <h2>More than a card in your wallet</h2>
            </div>
            <p className="section-lede">
              The union exists to make the job safer, fairer and more predictable. These are the
              services every member can use.
            </p>
          </div>
          <div className="benefit-grid">
            {MEMBER_BENEFITS.map((benefit) => (
              <article key={benefit.title} className="benefit-card">
                <span className="benefit-icon">
                  <Icon name={benefit.icon} size={22} />
                </span>
                <h3>{benefit.title}</h3>
                <p>{benefit.copy}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container container-narrow">
          <div className="card join-signed-in">
            <span className="empty-icon"><Icon name="fileText" size={26} /></span>
            <span className="eyebrow">Ready to join?</span>
            <h2>Start with just your name and email.</h2>
            <p>
              The application starts with a few basics, then verifies your email before asking for
              your vehicle and emergency contact details. Need help? Call the membership desk on{' '}
              {BRAND.memberLine}.
            </p>
            <div className="join-signed-in-actions">
              {member ? (
                <Link to="/portal" className="btn btn-primary">
                  Open my portal <Icon name="arrowRight" size={16} />
                </Link>
              ) : isStaff ? (
                <Link to="/admin" className="btn btn-primary">
                  Open the admin workspace <Icon name="arrowRight" size={16} />
                </Link>
              ) : (
                <Link to="/apply" className="btn btn-primary btn-lg">
                  Start your application <Icon name="arrowRight" size={16} />
                </Link>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="section section-alt">
        <div className="container container-narrow">
          <div className="section-head">
            <div>
              <span className="eyebrow">FAQ</span>
              <h2>Questions before you join</h2>
            </div>
          </div>
          <div className="faq-list">
            {FAQS.map((faq) => (
              <details key={faq.question} className="faq-item">
                <summary>
                  {faq.question}
                  <Icon name="chevronDown" size={18} />
                </summary>
                <p>{faq.answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
